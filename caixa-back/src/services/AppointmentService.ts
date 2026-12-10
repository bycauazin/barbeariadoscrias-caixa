import type { Appointment, PaymentMethod } from "@prisma/client";
import AppointmentDao, { type AppointmentWithDetails } from "../daos/AppointmentDao.ts";
import AppointmentItemDao from "../daos/AppointmentItemDao.ts";
import ServiceDao from "../daos/ServiceDao.ts";
import TabPaymentDao from "../daos/TabPaymentDao.ts";
import { withTransaction } from "../database/transaction.ts";
import type { Tx } from "../database/types.ts";
import type { AppointmentInput } from "../forms/appointment/Save.ts";
import { APPOINTMENT_MAX_DAYS_BACK, PAYMENT_METHODS, TOP_SERVICES_DAYS } from "../shared/constants.ts";
import { AppError, NotFoundError, ValidationError } from "../shared/errors.ts";
import type { MemberScope, Scope } from "../shared/scope.ts";
import ClientService from "./ClientService.ts";
import TabService from "./TabService.ts";
import { appointmentTotal, dayClosing, isCourtesy, localDateTime, paidCents, paymentParts, splitError } from "../utils/appointmentUtils.ts";
import { addDays, civilDateToDb, dbToCivilDate } from "../utils/dateUtils.ts";

const notFound = () => new NotFoundError("Atendimento não encontrado.");
const fieldError = (field: string, message: string) => new ValidationError("Verifique os campos destacados.", { [field]: message });

/** How long a same appointment counts as "parece repetido" (a double tap, two phones, a retry). */
const DUPLICATE_WINDOW_MS = 3 * 60_000;
/** An edit this long after the launch shows as "editado". */
const EDITED_AFTER_MS = 2_000;

const toDto = (a: AppointmentWithDetails) => ({
  id: a.id,
  date: dbToCivilDate(a.date),
  time: a.time,
  paymentMethod: a.paymentMethod,
  split: a.splitMethod && a.splitCents ? { method: a.splitMethod, amountCents: a.splitCents } : null,
  courtesy: isCourtesy(a),
  /** Part left in the Livro da Pimenta (0 = paid in full). */
  owedCents: a.owedCents,
  /** Paid at the time (total − owed). */
  paidCents: paidCents(a),
  /** Each part of the payment at the time ([] for a cortesia or a fiado in full). */
  payments: paymentParts(a).map((p) => ({ method: p.method as PaymentMethod, amountCents: p.cents })),
  client: a.client,
  note: a.note,
  totalCents: a.totalCents,
  items: a.items.map((i) => ({ id: i.id, serviceId: i.serviceId, name: i.name, priceCents: i.priceCents })),
  createdAt: a.createdAt.toISOString(),
  updatedAt: a.updatedAt.toISOString(),
  edited: a.updatedAt.getTime() - a.createdAt.getTime() > EDITED_AFTER_MS,
});

/** An appointment as the screens get it. */
export type AppointmentDto = ReturnType<typeof toDto>;

/** Re-read after a write in the same transaction: it is there unless something is badly wrong. */
const mustExist = (row: AppointmentWithDetails | null): AppointmentWithDetails => {
  if (!row) throw new Error("Appointment written in this transaction was not found.");
  return row;
};

/**
 * Atendimentos (individual): only the barber who did them sees, edits or
 * undoes them. Every query goes through the request's scope (shop AND user,
 * from the session): another partner's appointment is simply not found (404).
 *
 * An appointment has one or more services from the shop's list, each with
 * the price charged (the list price unless typed otherwise), the payment
 * method, and optionally the client's name and a note. Total = sum of the
 * items, computed here. Editing and deleting go through the Histórico.
 */
class AppointmentService {
  today(scope: MemberScope): string {
    return localDateTime(scope.timezone).date;
  }

  /**
   * The day's list and its closing by payment method (the "Hoje" screen).
   * What clients paid back that day from the Livro da Pimenta comes in the
   * closing and in `received` (the money enters on the day it was paid).
   */
  async listDay(scope: MemberScope, date = this.today(scope)) {
    const [rows, received] = await Promise.all([AppointmentDao.listDay(scope, date), TabPaymentDao.listDay(scope, date)]);
    const appointments = rows.map(toDto);
    return {
      date,
      today: this.today(scope),
      appointments,
      received: received.map((r) => ({ id: r.id, time: r.time, method: r.method, amountCents: r.amountCents, note: r.note, client: { id: r.client.id, name: r.client.name, note: r.client.note } })),
      closing: dayClosing(rows, PAYMENT_METHODS, received),
    };
  }

  async get(scope: Scope, id: string): Promise<AppointmentDto> {
    const row = await AppointmentDao.findWithDetails(scope, id);
    if (!row) throw notFound();
    return toDto(row);
  }

  async create(scope: MemberScope, input: AppointmentInput): Promise<AppointmentDto> {
    return withTransaction(async (tx) => {
      const { data, items } = await this.build(scope, input, null, tx);
      if (!input.allowDuplicate) await this.refuseDuplicate(scope, data, items, tx);
      const appointment = await AppointmentDao.create(scope, data, { tx });
      await AppointmentItemDao.createMany(scope, items.map((i) => ({ ...i, appointmentId: appointment.id })), { tx });
      return toDto(mustExist(await AppointmentDao.findWithDetails(scope, appointment.id, { tx })));
    });
  }

  /** Replaces the appointment's details and services (one action in the Histórico). */
  async update(scope: MemberScope, id: string, input: AppointmentInput): Promise<AppointmentDto> {
    return withTransaction(async (tx) => {
      const current = await AppointmentDao.find(scope, id, { tx });
      if (!current) throw notFound();
      const { data, items } = await this.build(scope, input, current, tx);
      await AppointmentItemDao.deleteMany(scope, { appointmentId: id }, { tx });
      await AppointmentDao.update(scope, id, data, { tx });
      await AppointmentItemDao.createMany(scope, items.map((i) => ({ ...i, appointmentId: id })), { tx });
      // Less fiado (or another client) must not leave the old client owing less than they already paid back.
      if (current.owedCents > 0 && current.clientId) await TabService.assertNotOverpaid(scope, current.clientId, tx);
      return toDto(mustExist(await AppointmentDao.findWithDetails(scope, id, { tx })));
    });
  }

  /** Items first, so the Histórico keeps them and "Desfazer" brings the whole appointment back. */
  async remove(scope: Scope, id: string): Promise<void> {
    await withTransaction(async (tx) => {
      const current = await AppointmentDao.find(scope, id, { tx });
      if (!current) throw notFound();
      await AppointmentItemDao.deleteMany(scope, { appointmentId: id }, { tx });
      await AppointmentDao.delete(scope, id, { tx });
      if (current.owedCents > 0 && current.clientId) await TabService.assertNotOverpaid(scope, current.clientId, tx);
    });
  }

  /** How many times the barber used each service lately ("mais usados primeiro"). Their own numbers only. */
  async topServices(scope: MemberScope) {
    const rows = await AppointmentItemDao.usesSince(scope, addDays(this.today(scope), -TOP_SERVICES_DAYS));
    return rows.map((r) => ({ serviceId: r.serviceId, count: r._count._all })).sort((a, b) => b.count - a.count);
  }

  // ───── helpers ─────

  /**
   * "Parece repetido": the same services, payment, client and time launched
   * on the same day in the last few minutes (a double tap, the app and the
   * bot, a retry after the signal dropped). 409 DUPLICATE; the screen asks
   * and sends `allowDuplicate` when it really was another client.
   */
  async refuseDuplicate(scope: MemberScope, data: Awaited<ReturnType<AppointmentService["build"]>>["data"], items: { serviceId: string; priceCents: number }[], tx: Tx): Promise<void> {
    const since = new Date(Date.now() - DUPLICATE_WINDOW_MS);
    const recent = await AppointmentDao.listRecentSame(scope, dbToCivilDate(data.date), data.totalCents, since, { tx });
    const key = (list: readonly { serviceId: string | null; priceCents: number }[]) => list.map((i) => `${i.serviceId}:${i.priceCents}`).sort().join("|");
    const same = recent.find(
      (a) =>
        a.time === data.time &&
        a.paymentMethod === data.paymentMethod &&
        a.splitMethod === data.splitMethod &&
        a.splitCents === data.splitCents &&
        a.owedCents === data.owedCents &&
        a.clientId === data.clientId &&
        key(a.items) === key(items),
    );
    if (same) throw new AppError("DUPLICATE", `Você já lançou esse mesmo atendimento às ${same.time}.`, 409, { duplicateOf: same.id });
  }

  /**
   * Turns the request into rows. Date and time default to now in the shop's
   * time zone (or, when editing, to the appointment's own). The services must
   * be the shop's; each item keeps the name and the price charged.
   */
  async build(scope: MemberScope, input: AppointmentInput, current: Appointment | null, tx: Tx) {
    const now = localDateTime(scope.timezone);
    const date = input.date ?? (current ? dbToCivilDate(current.date) : now.date);
    const time = input.time ?? (current ? current.time : now.time);
    if (date > now.date) throw new ValidationError("Verifique os campos destacados.", { date: "A data não pode ser no futuro." });
    if (date < addDays(now.date, -APPOINTMENT_MAX_DAYS_BACK)) throw new ValidationError("Verifique os campos destacados.", { date: "Data muito antiga." });

    const ids = [...new Set(input.items.map((i) => i.serviceId))];
    const services = new Map((await ServiceDao.findMany(scope, ids, { tx })).map((s) => [s.id, s]));
    if (services.size !== ids.length) throw new ValidationError("Verifique os campos destacados.", { items: "Serviço não encontrado. Recarregue a lista." });
    const courtesy = input.courtesy === true;
    const items = input.items.map((item, position) => {
      const service = services.get(item.serviceId);
      if (!service) throw new Error("Service checked above went missing.");
      return { serviceId: service.id, name: service.name, priceCents: courtesy ? 0 : (item.priceCents ?? service.priceCents), position };
    });
    const totalCents = appointmentTotal(items);
    const owedCents = courtesy ? 0 : (input.owedCents ?? current?.owedCents ?? 0);
    if (owedCents > totalCents) throw fieldError("owedCents", "O fiado não pode passar do total.");
    const paidNowCents = totalCents - owedCents;
    // Nothing paid now (cortesia or fiado in full): no method. Otherwise the method of what was paid.
    const paymentMethod = paidNowCents === 0 ? null : (input.paymentMethod ?? null);
    if (paidNowCents > 0 && !paymentMethod) throw fieldError("paymentMethod", "Escolha a forma de pagamento.");
    const split = paymentMethod ? (input.split ?? null) : null;
    const badSplit = paymentMethod ? splitError(paidNowCents, paymentMethod, split, owedCents > 0) : null;
    if (badSplit) throw fieldError("split", badSplit);

    let clientId = current?.clientId ?? null;
    if (input.clientId !== undefined) clientId = input.clientId ? await ClientService.requireId(scope, input.clientId, tx) : null;
    else if (input.clientName !== undefined) clientId = input.clientName ? await ClientService.idFor(scope, input.clientName, tx) : null;
    if (owedCents > 0 && !clientId) {
      if (input.clientId === undefined) throw fieldError("clientName", "Quem ficou devendo? Escreva o nome do cliente.");
      throw fieldError("clientId", "Quem ficou devendo? Escolha o cliente.");
    }
    const note = input.note !== undefined ? input.note : (current?.note ?? null);

    return {
      data: { date: civilDateToDb(date), time, paymentMethod, splitMethod: split?.method ?? null, splitCents: split?.amountCents ?? null, owedCents, clientId, note, totalCents },
      items,
    };
  }

}

export default new AppointmentService();
