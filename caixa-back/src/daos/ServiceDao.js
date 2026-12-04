import { ShopDataDao } from "./ScopedDao.js";

/** The shop's service list (shop level: every partner sees and edits it). */
class ServiceDao extends ShopDataDao {
  constructor() {
    super("service");
  }

  list(scope, options = {}) {
    return this.findAll(scope, { orderBy: [{ position: "asc" }, { createdAt: "asc" }] }, options);
  }

  /** The shop's services among `ids` (a stranger's id simply is not found). */
  findMany(scope, ids, options = {}) {
    return this.findAll(scope, { where: { id: { in: ids } } }, options);
  }

  async nextPosition(scope, options = {}) {
    const last = await this.findAll(scope, { orderBy: { position: "desc" }, take: 1, select: { position: true } }, options);
    return (last[0]?.position ?? -1) + 1;
  }
}

export default new ServiceDao();
