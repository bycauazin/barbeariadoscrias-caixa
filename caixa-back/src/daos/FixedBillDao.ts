import type { DaoOptions } from "../database/types.ts";
import { ShopDataDao, type ShopScope } from "./ScopedDao.ts";

/** The shop's fixed monthly bills (shared). */
class FixedBillDao extends ShopDataDao<"fixedBill"> {
  constructor() {
    super("fixedBill");
  }

  list(scope: ShopScope, options: DaoOptions = {}) {
    return this.findAll(scope, { orderBy: [{ dueDay: "asc" }, { name: "asc" }] }, options);
  }
}

export default new FixedBillDao();
