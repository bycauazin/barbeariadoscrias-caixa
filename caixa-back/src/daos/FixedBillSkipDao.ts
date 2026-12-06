import type { DaoOptions } from "../database/types.ts";
import { ShopDataDao, type ShopScope } from "./ScopedDao.ts";

/** "Não houve este mês" of the shop's fixed bills (shared). */
class FixedBillSkipDao extends ShopDataDao<"fixedBillSkip"> {
  constructor() {
    super("fixedBillSkip");
  }

  ofMonth(scope: ShopScope, month: string, options: DaoOptions = {}) {
    return this.findAll(scope, { where: { month } }, options);
  }

  findOne(scope: ShopScope, fixedBillId: string, month: string, options: DaoOptions = {}) {
    return this.model(options).findFirst({ where: { shopId: scope.shopId, fixedBillId, month } });
  }
}

export default new FixedBillSkipDao();
