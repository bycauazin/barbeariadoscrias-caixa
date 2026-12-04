import type { DaoOptions } from "../database/types.ts";
import { civilDateToDb } from "../utils/dateUtils.ts";
import { IndividualDao, memberFilter, shopFilter, type Scope, type ShopScope } from "./ScopedDao.ts";

/** The services done in a barber's appointments (individual). */
class AppointmentItemDao extends IndividualDao<"appointmentItem"> {
  constructor() {
    super("appointmentItem");
  }

  /** Times the barber used each service since `fromDate` (their own appointments only). */
  usesSince(scope: Scope, fromDate: string, options: DaoOptions = {}) {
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
  async serviceWasUsed(scope: ShopScope, serviceId: string, options: DaoOptions = {}): Promise<boolean> {
    const row = await this.db(options).appointmentItem.findFirst({ where: { ...shopFilter(scope), serviceId }, select: { id: true } });
    return Boolean(row);
  }
}

export default new AppointmentItemDao();
