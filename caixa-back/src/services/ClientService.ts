import AppointmentDao from "../daos/AppointmentDao.ts";
import ClientDao from "../daos/ClientDao.ts";
import TabEntryDao from "../daos/TabEntryDao.ts";
import TabPaymentDao from "../daos/TabPaymentDao.ts";
import { withTransaction } from "../database/transaction.ts";
import type { Tx } from "../database/types.ts";
import { withoutHistory } from "../shared/history.ts";
import { CLIENT_GONE_DAYS } from "../shared/constants.ts";
import { NotFoundError, ValidationError } from "../shared/errors.ts";
import type { MemberScope, Scope } from "../shared/scope.ts";
import { localDateTime } from "../utils/appointmentUtils.ts";
import { addDays, dbToCivilDate } from "../utils/dateUtils.ts";
import { periodDays } from "../utils/reportUtils.ts";

/**
 * "Clientes" (individual): a barber's own registered clients, with
 * visits, total spent, last visit and the number assigned at registration.
 */
class ClientService {
  async list(scope: MemberScope) {
    const today = localDateTime(scope.timezone).date;
    const goneBefore = addDays(today, -CLIENT_GONE_DAYS);
    const [clients, stats] = await Promise.all([ClientDao.list(scope), AppointmentDao.statsByClient(scope)]);
    const byClient = new Map(stats.map((s) => [s.clientId, s]));
    return clients
      .map((c) => {
        const s = byClient.get(c.id);
        const lastVisit = s?._max.date ? dbToCivilDate(s._max.date) : null;
        return {
          id: c.id,
          name: c.name,
          number: c.number,
          visits: s?._count._all ?? 0,
          totalCents: s?._sum.totalCents ?? 0,
          lastVisit,
          daysAway: lastVisit ? periodDays({ from: lastVisit, to: today }) - 1 : null,
          gone: lastVisit !== null && lastVisit < goneBefore,
        };
      })
      .sort((a, b) => (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "") || a.name.localeCompare(b.name, "pt-BR"));
  }

  async create(scope: MemberScope, name: string) {
    return withTransaction(async (tx) => {
      await ClientDao.lockName(scope, name, tx);
      const { id, number } = await ClientDao.create(scope, { name }, { tx });
      return { id, name, number };
    });
  }

  async rename(scope: MemberScope, id: string, name: string) {
    return withTransaction(async (tx) => {
      const client = await ClientDao.find(scope, id, { tx });
      if (!client) throw notFound();
      await ClientDao.lockName(scope, name, tx);
      const row = await ClientDao.update(scope, id, { name }, { tx });
      return { id: row.id, name: row.name, number: row.number };
    });
  }

  /**
   * "Juntar clientes": the same person written two ways. Every visit of `id`
   * goes to `intoId` and `id` is deleted, in one action of the Histórico
   * (Desfazer separates them again). Their Livro da Pimenta goes along.
   */
  async merge(scope: MemberScope, id: string, intoId: string) {
    if (id === intoId) throw new ValidationError("Verifique os campos destacados.", { intoId: "Escolha outro cliente." });
    return withTransaction(async (tx) => {
      const [from, into] = await Promise.all([ClientDao.find(scope, id, { tx }), ClientDao.find(scope, intoId, { tx })]);
      if (!from || !into) throw notFound();
      const { count } = await AppointmentDao.moveClient(scope, id, intoId, { tx });
      await TabEntryDao.moveClient(scope, id, intoId, { tx });
      await TabPaymentDao.moveClient(scope, id, intoId, { tx });
      await ClientDao.delete(scope, id, { tx });
      return { id: into.id, name: into.name, moved: count };
    });
  }

  /**
   * The barber's client with this name, created when new (appointments and
   * the Livro da Pimenta). Creating a client is not an action of its own in
   * the Histórico: undoing the appointment keeps the name for the suggestions
   * (it has no numbers by itself).
   */
  async idFor(scope: Scope, name: string, tx: Tx): Promise<string> {
    await ClientDao.lockName(scope, name, tx);
    const matches = await ClientDao.findByName(scope, name, { tx });
    if (matches.length > 1) {
      const message = "Há mais de um cliente com esse nome. Escolha pelo código no app.";
      throw new ValidationError(message, { clientName: message });
    }
    return matches[0]?.id ?? (await withoutHistory(() => ClientDao.create(scope, { name }, { tx }))).id;
  }

  async requireId(scope: Scope, id: string, tx: Tx): Promise<string> {
    if (!(await ClientDao.find(scope, id, { tx }))) throw notFound();
    return id;
  }
}

const notFound = () => new NotFoundError("Cliente não encontrado.");

export default new ClientService();
