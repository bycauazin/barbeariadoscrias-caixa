import AppointmentDao from "../daos/AppointmentDao.ts";
import ClientDao from "../daos/ClientDao.ts";
import { CLIENT_GONE_DAYS } from "../shared/constants.ts";
import type { MemberScope } from "../shared/scope.ts";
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
}

export default new ClientService();
