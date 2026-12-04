import { civilDateToDb } from "../utils/dateUtils.js";
import { IndividualDao, memberFilter, shopFilter } from "./ScopedDao.js";

/** The services done in a barber's appointments (individual). */
class AppointmentItemDao extends IndividualDao {
  constructor() {
    super("appointmentItem");
  }

  /** Times the barber used each service since `fromDate` (their own appointments only). */
  usesSince(scope, fromDate, options = {}) {
    return this.db(options).appointmentItem.groupBy({
      by: ["serviceId"],
      where: { ...memberFilter(scope), serviceId: { not: null }, appointment: { date: { gte: civilDateToDb(fromDate) } } },
      _count: { _all: true },
    });
  }

  /**
   * True when any appointment of the shop (any partner) used the service: then
   * it is deactivated, never deleted. Answers yes/no only, never whose or how many.
   */
  async serviceWasUsed(scope, serviceId, options = {}) {
    const row = await this.db(options).appointmentItem.findFirst({ where: { ...shopFilter(scope), serviceId }, select: { id: true } });
    return Boolean(row);
  }
}

export default new AppointmentItemDao();
