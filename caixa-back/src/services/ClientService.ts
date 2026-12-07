import AppointmentDao from "../daos/AppointmentDao.ts";
import ClientDao from "../daos/ClientDao.ts";
import TabEntryDao from "../daos/TabEntryDao.ts";
import TabPaymentDao from "../daos/TabPaymentDao.ts";
import { withTransaction } from "../database/transaction.ts";
import type { Tx } from "../database/types.ts";
import { withoutHistory } from "../shared/history.ts";
import { CLIENT_GONE_DAYS } from "../shared/constants.ts";
import { AppError, NotFoundError, ValidationError, isUniqueViolation } from "../shared/errors.ts";
import type { MemberScope, Scope } from "../shared/scope.ts";
import { localDateTime } from "../utils/appointmentUtils.ts";
import { addDays, dbToCivilDate } from "../utils/dateUtils.ts";
import { periodDays } from "../utils/reportUtils.ts";

/**
 * "Clientes" (individual): each barber has their own. A client is born from
 * the name typed in an appointment; the list feeds the name suggestions and
 * the Clientes screen (visits, total spent, last visit, "sumido" after
 * CLIENT_GONE_DAYS). Only the barber's own numbers.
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
          visits: s?._count._all ?? 0,
          totalCents: s?._sum.totalCents ?? 0,
          lastVisit,
          daysAway: lastVisit ? periodDays({ from: lastVisit, to: today }) - 1 : null,
          gone: lastVisit !== null && lastVisit < goneBefore,
        };
      })
      .sort((a, b) => (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "") || a.name.localeCompare(b.name, "pt-BR"));
  }

  /**
   * Fixes a client's name ("Joao" → "João"). When another client of the
   * barber already has that name, answers 409 NAME_TAKEN with its id: the
   * screen offers "Juntar" instead (two names for the same person).
   */
  async rename(scope: MemberScope, id: string, name: string) {
    return withTransaction(async (tx) => {
      const client = await ClientDao.find(scope, id, { tx });
      if (!client) throw notFound();
      const other = await ClientDao.findByName(scope, name, { tx });
      if (other && other.id !== id) throw nameTaken(other.id, other.name);
      try {
        const row = await ClientDao.update(scope, id, { name }, { tx });
        return { id: row.id, name: row.name };
      } catch (error) {
        if (isUniqueViolation(error)) throw new ValidationError("Verifique os campos destacados.", { name: "Já existe um cliente com esse nome." });
        throw error;
      }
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

const notFound = () => new NotFoundError("Cliente não encontrado.");
const nameTaken = (id: string, name: string) => new AppError("NAME_TAKEN", `Você já tem um cliente “${name}”. Quer juntar os dois?`, 409, { name: "Já existe um cliente com esse nome.", existingId: id });

export default new ClientService();
