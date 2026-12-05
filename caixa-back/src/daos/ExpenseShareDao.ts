import type { DaoOptions } from "../database/types.ts";
import { civilDateToDb } from "../utils/dateUtils.ts";
import { ShopDataDao, shopFilter, type Scope } from "./ScopedDao.ts";

/** Each partner's part of the shop's expenses (shared). */
class ExpenseShareDao extends ShopDataDao<"expenseShare"> {
  constructor() {
    super("expenseShare");
  }

  /**
   * The requester's own parts of the expenses dated in a period (for their
   * individual profit). Always the session's user: never another partner's.
   */
  async mySharesBetween(scope: Scope, from: string, to: string, options: DaoOptions = {}): Promise<number> {
    const result = await this.db(options).expenseShare.aggregate({
      where: { ...shopFilter(scope), userId: scope.userId, expense: { date: { gte: civilDateToDb(from), lte: civilDateToDb(to) } } },
      _sum: { shareCents: true },
    });
    return result._sum.shareCents ?? 0;
  }
}

export default new ExpenseShareDao();
