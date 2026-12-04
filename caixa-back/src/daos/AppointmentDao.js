import { civilDateToDb } from "../utils/dateUtils.js";
import { IndividualDao, memberFilter } from "./ScopedDao.js";

const WITH_DETAILS = {
  client: { select: { id: true, name: true } },
  items: { orderBy: { position: "asc" }, select: { id: true, serviceId: true, name: true, priceCents: true } },
};

/** A barber's own appointments (individual). */
class AppointmentDao extends IndividualDao {
  constructor() {
    super("appointment");
  }

  findWithDetails(scope, id, options = {}) {
    return this.db(options).appointment.findFirst({ where: { id, ...memberFilter(scope) }, include: WITH_DETAILS });
  }

  /** One day of the barber's appointments, in time order. */
  listDay(scope, date, options = {}) {
    return this.db(options).appointment.findMany({
      where: { ...memberFilter(scope), date: civilDateToDb(date) },
      orderBy: [{ time: "asc" }, { createdAt: "asc" }],
      include: WITH_DETAILS,
    });
  }

  /** Per client of the barber: visits, total spent and the last visit. */
  statsByClient(scope, options = {}) {
    return this.db(options).appointment.groupBy({
      by: ["clientId"],
      where: { ...memberFilter(scope), clientId: { not: null } },
      _count: { _all: true },
      _sum: { totalCents: true },
      _max: { date: true },
    });
  }
}

export default new AppointmentDao();
