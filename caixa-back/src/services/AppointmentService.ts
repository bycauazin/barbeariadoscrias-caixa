import type { Appointment, PaymentMethod } from "@prisma/client";
import AppointmentDao, { type AppointmentWithDetails } from "../daos/AppointmentDao.ts";
import AppointmentItemDao from "../daos/AppointmentItemDao.ts";
import ClientDao from "../daos/ClientDao.ts";
import ServiceDao from "../daos/ServiceDao.ts";
import { withTransaction } from "../database/transaction.ts";
import type { Tx } from "../database/types.ts";
import type { AppointmentInput } from "../forms/appointment/Save.ts";
import { APPOINTMENT_MAX_DAYS_BACK, PAYMENT_METHODS, TOP_SERVICES_DAYS } from "../shared/constants.ts";
import { AppError, NotFoundError, ValidationError, isUniqueViolation } from "../shared/errors.ts";
import { withoutHistory } from "../shared/history.ts";
import type { MemberScope, Scope } from "../shared/scope.ts";
import { appointmentTotal, dayClosing, localDateTime, paymentParts, splitError } from "../utils/appointmentUtils.ts";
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
  courtesy: a.paymentMethod === null,
  /** Each part of the payment ([] for a cortesia). */
  payments: paymentParts(a).map((p) => ({ method: p.method as PaymentMethod, amountCents: p.cents })),
  client: a.client ? { id: a.client.id, name: a.client.name } : null,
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

  /** The day's list and its closing by payment method (the "Hoje" screen). */
  async listDay(scope: MemberScope, date = this.today(scope)) {
    const rows = await AppointmentDao.listDay(scope, date);
    const appointments = rows.map(toDto);
    return { date, today: this.today(scope), appointments, closing: dayClosing(rows, PAYMENT_METHODS) };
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
      return toDto(mustExist(await AppointmentDao.findWithDetails(scope, id, { tx })));
    });
  }

  /** Items first, so the Histórico keeps them and "Desfazer" brings the whole appointment back. */
  async remove(scope: Scope, id: string): Promise<void> {
    await withTransaction(async (tx) => {
      if (!(await AppointmentDao.find(scope, id, { tx }))) throw notFound();
      await AppointmentItemDao.deleteMany(scope, { appointmentId: id }, { tx });
      await AppointmentDao.delete(scope, id, { tx });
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
    const paymentMethod = courtesy ? null : (input.paymentMethod ?? null);
    if (!courtesy && !paymentMethod) throw fieldError("paymentMethod", "Escolha a forma de pagamento.");
    const split = courtesy ? null : (input.split ?? null);
    const badSplit = paymentMethod ? splitError(totalCents, paymentMethod, split) : null;
    if (badSplit) throw fieldError("split", badSplit);

    let clientId = current?.clientId ?? null;
    if (input.clientName !== undefined) clientId = input.clientName ? await this.clientIdFor(scope, input.clientName, tx) : null;
    const note = input.note !== undefined ? input.note : (current?.note ?? null);

    return {
      data: { date: civilDateToDb(date), time, paymentMethod, splitMethod: split?.method ?? null, splitCents: split?.amountCents ?? null, clientId, note, totalCents },
      items,
    };
  }

  /**
   * The barber's client with this name, created when new. Creating a client is
   * not an action of its own in the Histórico: undoing the appointment keeps
   * the name for the suggestions (it has no numbers by itself).
   */
  async clientIdFor(scope: Scope, name: string, tx: Tx): Promise<string> {
    const existing = await ClientDao.findByName(scope, name, { tx });
    if (existing) return existing.id;
    try {
      return (await withoutHistory(() => ClientDao.create(scope, { name }, { tx }))).id;
    } catch (error) {
      const raced = isUniqueViolation(error) ? await ClientDao.findByName(scope, name, { tx }) : null;
      if (raced) return raced.id;
      throw error;
    }
  }
}

export default new AppointmentService();
