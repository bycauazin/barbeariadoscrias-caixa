import type { DaoOptions } from "../database/types.ts";
import { ShopDataDao, shopFilter, type ShopScope } from "./ScopedDao.ts";

/** The shop's service list (shop level: every partner sees and edits it). */
class ServiceDao extends ShopDataDao<"service"> {
  constructor() {
    super("service");
  }

  list(scope: ShopScope, options: DaoOptions = {}) {
    return this.findAll(scope, { orderBy: [{ position: "asc" }, { createdAt: "asc" }] }, options);
  }

  /** The shop's services among `ids` (a stranger's id simply is not found). */
  findMany(scope: ShopScope, ids: string[], options: DaoOptions = {}) {
    return this.findAll(scope, { where: { id: { in: ids } } }, options);
  }

  async nextPosition(scope: ShopScope, options: DaoOptions = {}): Promise<number> {
    const last = await this.model(options).findMany({ orderBy: { position: "desc" }, take: 1, select: { position: true }, where: shopFilter(scope) });
    return (last[0]?.position ?? -1) + 1;
  }
}

export default new ServiceDao();
