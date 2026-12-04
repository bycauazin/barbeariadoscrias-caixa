import AppointmentDao from "../daos/AppointmentDao.ts";
import ClientDao from "../daos/ClientDao.ts";
import type { Scope } from "../shared/scope.ts";
import { dbToCivilDate } from "../utils/dateUtils.ts";

/**
 * "Clientes" (individual): each barber has their own. A client is born from
 * the name typed in an appointment; the list feeds the name suggestions and,
 * in stage 5, the Clientes screen. Only the barber's own numbers.
 */
class ClientService {
  async list(scope: Scope) {
    const [clients, stats] = await Promise.all([ClientDao.list(scope), AppointmentDao.statsByClient(scope)]);
    const byClient = new Map(stats.map((s) => [s.clientId, s]));
    return clients
      .map((c) => {
        const s = byClient.get(c.id);
        return { id: c.id, name: c.name, visits: s?._count._all ?? 0, totalCents: s?._sum.totalCents ?? 0, lastVisit: s?._max.date ? dbToCivilDate(s._max.date) : null };
      })
      .sort((a, b) => (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "") || a.name.localeCompare(b.name, "pt-BR"));
  }
}

export default new ClientService();
