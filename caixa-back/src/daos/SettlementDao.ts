import type { DaoOptions } from "../database/types.ts";
import { civilDateToDb } from "../utils/dateUtils.ts";
import { ShopDataDao, shopFilter, type ShopScope } from "./ScopedDao.ts";

/** "Acertos" between partners (shared). */
class SettlementDao extends ShopDataDao<"settlement"> {
  constructor() {
    super("settlement");
  }

  listBetween(scope: ShopScope, from: string, to: string, options: DaoOptions = {}) {
    return this.findAll(scope, { where: { date: { gte: civilDateToDb(from), lte: civilDateToDb(to) } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }, options);
  }

  forBalance(scope: ShopScope, options: DaoOptions = {}) {
    return this.model(options).findMany({ where: shopFilter(scope), select: { fromUserId: true, toUserId: true, amountCents: true } });
  }

  /** True when a settlement was recorded after `instant` (an older expense already went into it), not counting `except`. */
  async existsAfter(scope: ShopScope, instant: Date, except: readonly string[] = [], options: DaoOptions = {}): Promise<boolean> {
    return (await this.count(scope, { createdAt: { gt: instant }, id: { notIn: [...except] } }, options)) > 0;
  }
}

export default new SettlementDao();
