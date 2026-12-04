import type { Prisma } from "@prisma/client";
import type { DaoOptions } from "../database/types.ts";
import { civilDateToDb } from "../utils/dateUtils.ts";
import { IndividualDao, memberFilter, type Scope } from "./ScopedDao.ts";

const WITH_DETAILS = {
  client: { select: { id: true, name: true } },
  items: { orderBy: { position: "asc" }, select: { id: true, serviceId: true, name: true, priceCents: true } },
} satisfies Prisma.AppointmentInclude;

/** An appointment with its client and items, as the screens get it. */
export type AppointmentWithDetails = Prisma.AppointmentGetPayload<{ include: typeof WITH_DETAILS }>;

/** A barber's own appointments (individual). */
class AppointmentDao extends IndividualDao<"appointment"> {
  constructor() {
    super("appointment");
  }

  findWithDetails(scope: Scope, id: string, options: DaoOptions = {}): Promise<AppointmentWithDetails | null> {
    return this.db(options).appointment.findFirst({ where: { id, ...memberFilter(scope) }, include: WITH_DETAILS });
  }

  /** One day of the barber's appointments, in time order. */
  listDay(scope: Scope, date: string, options: DaoOptions = {}): Promise<AppointmentWithDetails[]> {
    return this.db(options).appointment.findMany({
      where: { ...memberFilter(scope), date: civilDateToDb(date) },
      orderBy: [{ time: "asc" }, { createdAt: "asc" }],
      include: WITH_DETAILS,
    });
  }

  /** Per client of the barber: visits, total spent and the last visit. */
  statsByClient(scope: Scope, options: DaoOptions = {}) {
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
