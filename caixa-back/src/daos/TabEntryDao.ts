import type { DaoOptions } from "../database/types.ts";
import { IndividualDao, memberFilter, type Scope } from "./ScopedDao.ts";

/** Debts written straight in a barber's Livro da Pimenta (individual). */
class TabEntryDao extends IndividualDao<"tabEntry"> {
  constructor() {
    super("tabEntry");
  }

  /** Per client: the sum written in the book and the oldest day. */
  sumsByClient(scope: Scope, options: DaoOptions = {}) {
    return this.db(options).tabEntry.groupBy({ by: ["clientId"], where: memberFilter(scope), _sum: { amountCents: true }, _min: { date: true } });
  }

  listOfClient(scope: Scope, clientId: string, options: DaoOptions = {}) {
    return this.db(options).tabEntry.findMany({ where: { ...memberFilter(scope), clientId }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] });
  }

  /** Moves every entry of one client to another (juntar clientes). */
  moveClient(scope: Scope, fromClientId: string, toClientId: string, options: DaoOptions = {}) {
    return this.updateMany(scope, { clientId: fromClientId }, { clientId: toClientId }, options);
  }
}

export default new TabEntryDao();
