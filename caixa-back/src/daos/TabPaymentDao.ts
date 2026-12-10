import type { DaoOptions } from "../database/types.ts";
import { civilDateToDb } from "../utils/dateUtils.ts";
import { IndividualDao, memberFilter, type Scope } from "./ScopedDao.ts";

/** "Recebi": what clients paid back from a barber's Livro da Pimenta (individual). */
class TabPaymentDao extends IndividualDao<"tabPayment"> {
  constructor() {
    super("tabPayment");
  }

  /** Per client: the sum paid back and the last day. */
  sumsByClient(scope: Scope, options: DaoOptions = {}) {
    return this.db(options).tabPayment.groupBy({ by: ["clientId"], where: memberFilter(scope), _sum: { amountCents: true }, _max: { date: true } });
  }

  listOfClient(scope: Scope, clientId: string, options: DaoOptions = {}) {
    return this.db(options).tabPayment.findMany({ where: { ...memberFilter(scope), clientId }, orderBy: [{ date: "asc" }, { time: "asc" }, { createdAt: "asc" }] });
  }

  /** One day of money received (the day's closing), with the client's name. */
  listDay(scope: Scope, date: string, options: DaoOptions = {}) {
    return this.db(options).tabPayment.findMany({
      where: { ...memberFilter(scope), date: civilDateToDb(date) },
      orderBy: [{ time: "asc" }, { createdAt: "asc" }],
      include: { client: { select: { id: true, name: true, note: true } } },
    });
  }

  /** Received between two civil dates (inclusive), for the reports. */
  listBetween(scope: Scope, from: string, to: string, options: DaoOptions = {}) {
    return this.db(options).tabPayment.findMany({
      where: { ...memberFilter(scope), date: { gte: civilDateToDb(from), lte: civilDateToDb(to) } },
      select: { date: true, method: true, amountCents: true },
    });
  }

  /** Moves every payment of one client to another (juntar clientes). */
  moveClient(scope: Scope, fromClientId: string, toClientId: string, options: DaoOptions = {}) {
    return this.updateMany(scope, { clientId: fromClientId }, { clientId: toClientId }, options);
  }
}

export default new TabPaymentDao();
