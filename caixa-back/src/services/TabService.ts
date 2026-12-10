import type { PaymentMethod } from "@prisma/client";
import AppointmentDao from "../daos/AppointmentDao.ts";
import ClientDao from "../daos/ClientDao.ts";
import TabEntryDao from "../daos/TabEntryDao.ts";
import TabPaymentDao from "../daos/TabPaymentDao.ts";
import { withTransaction } from "../database/transaction.ts";
import type { DaoOptions, Tx } from "../database/types.ts";
import type { TabEntryChange, TabEntryInput, TabPaymentRequest } from "../forms/tab/Save.ts";
import { APPOINTMENT_MAX_DAYS_BACK } from "../shared/constants.ts";
import { ConflictError, NotFoundError, ValidationError } from "../shared/errors.ts";
import type { MemberScope, Scope } from "../shared/scope.ts";
import { localDateTime } from "../utils/appointmentUtils.ts";
import { addDays, civilDateToDb, dbToCivilDate } from "../utils/dateUtils.ts";
import { formatBRL } from "../utils/moneyUtils.ts";
import { periodDays } from "../utils/reportUtils.ts";
import { openTabs, tabBalances, type TabSum } from "../utils/tabUtils.ts";
import ClientService from "./ClientService.ts";

const fieldError = (field: string, message: string) => new ValidationError("Verifique os campos destacados.", { [field]: message });
const clientNotFound = () => new NotFoundError("Cliente não encontrado.");
const day = (d: Date | null | undefined) => (d ? dbToCivilDate(d) : null);

/**
 * "Livro da Pimenta" (individual): the barber's fiado book — who owes them
 * and what. Only the barber who wrote it sees it; another partner's book is
 * never reached (every query goes through the session's scope: shop AND user).
 *
 * A debt is born from an appointment not paid in full (`owed_cents`) or is
 * written straight in the book ("Anotar fiado"). "Recebi" records a payment:
 * the money enters the barber's closing on the day it was paid, not on the
 * day of the cut. Everything goes through the Histórico (Desfazer works).
 */
class TabService {
  today(scope: MemberScope): string {
    return localDateTime(scope.timezone).date;
  }

  /** Balance of every client with something in the book. */
  async balances(scope: Scope, options: DaoOptions = {}) {
    const [owed, entries, payments] = await Promise.all([AppointmentDao.owedByClient(scope, options), TabEntryDao.sumsByClient(scope, options), TabPaymentDao.sumsByClient(scope, options)]);
    const sums = (rows: { clientId: string | null; cents: number | null; date: Date | null }[]): TabSum[] =>
      rows.flatMap((r) => (r.clientId ? [{ clientId: r.clientId, cents: r.cents ?? 0, date: day(r.date) }] : []));
    return tabBalances(
      sums(owed.map((r) => ({ clientId: r.clientId, cents: r._sum.owedCents, date: r._min.date }))),
      sums(entries.map((r) => ({ clientId: r.clientId, cents: r._sum.amountCents, date: r._min.date }))),
      sums(payments.map((r) => ({ clientId: r.clientId, cents: r._sum.amountCents, date: r._max.date }))),
    );
  }

  /** The book's first page: who owes, how much, since when. Most owed first. */
  async overview(scope: MemberScope) {
    const today = this.today(scope);
    const [balances, clients] = await Promise.all([this.balances(scope), ClientDao.list(scope)]);
    const byId = new Map(clients.map((c) => [c.id, c]));
    const open = openTabs(balances.values()).flatMap((b) => {
      const client = byId.get(b.clientId);
      if (!client) return [];
      return [{
        ...client,
        balanceCents: b.balanceCents,
        chargedCents: b.chargedCents,
        paidCents: b.paidCents,
        since: b.since,
        daysOpen: b.since ? periodDays({ from: b.since, to: today }) - 1 : null,
        lastPaymentDate: b.lastPaymentDate,
      }];
    });
    return { today, totalCents: open.reduce((sum, c) => sum + c.balanceCents, 0), clients: open };
  }

  /** One client's page: balance and every fiado, entry and payment, newest first. */
  async client(scope: MemberScope, clientId: string) {
    const client = await ClientDao.find(scope, clientId);
    if (!client) throw clientNotFound();
    const [appointments, entries, payments, balances] = await Promise.all([
      AppointmentDao.listOwedOfClient(scope, clientId),
      TabEntryDao.listOfClient(scope, clientId),
      TabPaymentDao.listOfClient(scope, clientId),
      this.balances(scope),
    ]);
    const b = balances.get(clientId);
    const moves = [
      ...appointments.map((a) => ({
        kind: "appointment" as const,
        id: a.id,
        date: dbToCivilDate(a.date),
        time: a.time,
        amountCents: a.owedCents,
        totalCents: a.totalCents,
        description: a.items.map((i) => i.name).join(" + "),
        note: a.note,
        method: null,
      })),
      ...entries.map((e) => ({ kind: "entry" as const, id: e.id, date: dbToCivilDate(e.date), time: null, amountCents: e.amountCents, totalCents: null, description: e.note ?? "Fiado anotado", note: e.note, method: null })),
      ...payments.map((p) => ({ kind: "payment" as const, id: p.id, date: dbToCivilDate(p.date), time: p.time, amountCents: p.amountCents, totalCents: null, description: "Pagou", note: p.note, method: p.method as PaymentMethod | null })),
    ].sort((x, y) => y.date.localeCompare(x.date) || (y.time ?? "").localeCompare(x.time ?? ""));
    return {
      client: { id: client.id, name: client.name, number: client.number, note: client.note, phone: client.phone },
      balanceCents: b?.balanceCents ?? 0,
      chargedCents: b?.chargedCents ?? 0,
      paidCents: b?.paidCents ?? 0,
      since: b?.since ?? null,
      moves,
    };
  }

  /** "Anotar fiado": a debt written straight in the book. */
  async addEntry(scope: MemberScope, input: TabEntryInput) {
    const date = this.checkDate(scope, input.date);
    const clientId = await withTransaction(async (tx) => {
      const id = input.clientId
        ? await ClientService.requireId(scope, input.clientId, tx)
        : input.clientName
          ? await ClientService.idFor(scope, input.clientName, tx)
          : null;
      if (!id) throw fieldError("clientId", "Escolha o cliente.");
      await TabEntryDao.create(scope, { clientId: id, date: civilDateToDb(date), amountCents: input.amountCents, note: input.note ?? null }, { tx });
      return id;
    });
    return this.client(scope, clientId);
  }

  async updateEntry(scope: MemberScope, id: string, input: Pick<TabEntryChange, "amountCents" | "date"> & { note?: string | null | undefined }) {
    const clientId = await withTransaction(async (tx) => {
      const entry = await TabEntryDao.find(scope, id, { tx });
      if (!entry) throw new NotFoundError("Anotação não encontrada.");
      const data: { amountCents?: number; date?: Date; note?: string | null } = {};
      if (input.amountCents !== undefined) data.amountCents = input.amountCents;
      if (input.date !== undefined) data.date = civilDateToDb(this.checkDate(scope, input.date));
      if (input.note !== undefined) data.note = input.note;
      await TabEntryDao.update(scope, id, data, { tx });
      await this.assertNotOverpaid(scope, entry.clientId, tx);
      return entry.clientId;
    });
    return this.client(scope, clientId);
  }

  async removeEntry(scope: MemberScope, id: string) {
    const clientId = await withTransaction(async (tx) => {
      const entry = await TabEntryDao.find(scope, id, { tx });
      if (!entry) throw new NotFoundError("Anotação não encontrada.");
      await TabEntryDao.delete(scope, id, { tx });
      await this.assertNotOverpaid(scope, entry.clientId, tx);
      return entry.clientId;
    });
    return this.client(scope, clientId);
  }

  /** "Recebi": never more than the client owes. Date and time default to now (the shop's time zone). */
  async receive(scope: MemberScope, input: Omit<TabPaymentRequest, "note"> & { note?: string | null | undefined }) {
    const now = localDateTime(scope.timezone);
    const date = this.checkDate(scope, input.date);
    await withTransaction(async (tx) => {
      if (!(await ClientDao.find(scope, input.clientId, { tx }))) throw clientNotFound();
      const balance = (await this.balances(scope, { tx })).get(input.clientId)?.balanceCents ?? 0;
      if (balance <= 0) throw fieldError("amountCents", "Esse cliente não deve nada.");
      if (input.amountCents > balance) throw fieldError("amountCents", `Ele deve ${formatBRL(balance)}. Lance no máximo isso.`);
      await TabPaymentDao.create(
        scope,
        { clientId: input.clientId, date: civilDateToDb(date), time: input.time ?? now.time, method: input.method, amountCents: input.amountCents, note: input.note ?? null },
        { tx },
      );
    });
    return this.client(scope, input.clientId);
  }

  async removePayment(scope: MemberScope, id: string) {
    const payment = await TabPaymentDao.find(scope, id);
    if (!payment) throw new NotFoundError("Pagamento não encontrado.");
    await TabPaymentDao.delete(scope, id);
    return this.client(scope, payment.clientId);
  }

  /**
   * After a change that lowers what a client owes (a fiado edited or deleted,
   * an entry removed): they cannot end up having paid back more than they
   * owed. 409, and the transaction rolls back.
   */
  async assertNotOverpaid(scope: Scope, clientId: string, tx: Tx): Promise<void> {
    const balance = (await this.balances(scope, { tx })).get(clientId)?.balanceCents ?? 0;
    if (balance < 0) {
      throw new ConflictError(`O cliente já pagou ${formatBRL(-balance)} a mais do que ficaria devendo. Apague antes o pagamento no Livro da Pimenta.`);
    }
  }

  // ───── helpers ─────

  checkDate(scope: MemberScope, date: string | undefined): string {
    const today = this.today(scope);
    const d = date ?? today;
    if (d > today) throw fieldError("date", "A data não pode ser no futuro.");
    if (d < addDays(today, -APPOINTMENT_MAX_DAYS_BACK)) throw fieldError("date", "Data muito antiga.");
    return d;
  }

}

export default new TabService();
