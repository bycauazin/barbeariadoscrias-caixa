import type { Prisma } from "@prisma/client";
import type { DaoOptions } from "../database/types.ts";
import { civilDateToDb } from "../utils/dateUtils.ts";
import { IndividualDao, memberFilter, type Scope } from "./ScopedDao.ts";

const WITH_DETAILS = {
  client: { select: { id: true, name: true, number: true, note: true, phone: true } },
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

  /** The barber's appointments between two civil dates (inclusive), for the reports. */
  listBetween(scope: Scope, from: string, to: string, options: DaoOptions = {}) {
    return this.db(options).appointment.findMany({
      where: { ...memberFilter(scope), date: { gte: civilDateToDb(from), lte: civilDateToDb(to) } },
      orderBy: [{ date: "asc" }, { time: "asc" }],
      select: { date: true, time: true, paymentMethod: true, splitMethod: true, splitCents: true, owedCents: true, totalCents: true, clientId: true, items: { select: { serviceId: true, name: true, priceCents: true } } },
    });
  }

  /** The barber's latest appointments (the bot's "últimos atendimentos"). */
  listLatest(scope: Scope, take: number, options: DaoOptions = {}): Promise<AppointmentWithDetails[]> {
    return this.db(options).appointment.findMany({ where: memberFilter(scope), orderBy: [{ date: "desc" }, { time: "desc" }, { createdAt: "desc" }], take, include: WITH_DETAILS });
  }

  /**
   * Appointments of the same day launched a moment ago with the same total
   * (the "parece repetido" warning). `since` is an instant.
   */
  listRecentSame(scope: Scope, date: string, totalCents: number, since: Date, options: DaoOptions = {}): Promise<AppointmentWithDetails[]> {
    return this.db(options).appointment.findMany({
      where: { ...memberFilter(scope), date: civilDateToDb(date), totalCents, createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      include: WITH_DETAILS,
    });
  }

  /** Moves every appointment of one client to another (juntar clientes). */
  moveClient(scope: Scope, fromClientId: string, toClientId: string, options: DaoOptions = {}) {
    return this.updateMany(scope, { clientId: fromClientId }, { clientId: toClientId }, options);
  }

  /** Livro da Pimenta: per client, the fiado left by appointments and the oldest one. */
  owedByClient(scope: Scope, options: DaoOptions = {}) {
    return this.db(options).appointment.groupBy({
      by: ["clientId"],
      where: { ...memberFilter(scope), owedCents: { gt: 0 } },
      _sum: { owedCents: true },
      _min: { date: true },
    });
  }

  /** A client's appointments with fiado, oldest first (the client's page in the Livro da Pimenta). */
  listOwedOfClient(scope: Scope, clientId: string, options: DaoOptions = {}): Promise<AppointmentWithDetails[]> {
    return this.db(options).appointment.findMany({
      where: { ...memberFilter(scope), clientId, owedCents: { gt: 0 } },
      orderBy: [{ date: "asc" }, { time: "asc" }],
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
