import { prisma } from "../database/prisma.js";
import { memberFilter, shopFilter } from "./ScopedDao.js";

/**
 * "Histórico", in two streams:
 * - INDIVIDUAL: the barber's own actions in their shop (only they see them);
 * - SHOP: the shop's actions, by any partner (every partner sees them).
 * Every read takes the request's scope (`req.scope`).
 */
class HistoryDao {
  db(options = {}) {
    return options.tx ?? prisma;
  }

  create(data, options = {}) {
    return this.db(options).historyAction.create({ data });
  }

  /** The stream an action belongs to, as a WHERE clause. */
  streamOf(action) {
    return action.scope === "SHOP" ? { scope: "SHOP", shopId: action.shopId } : { scope: "INDIVIDUAL", shopId: action.shopId, userId: action.userId };
  }

  listMine(scope, limit, options = {}) {
    return this.db(options).historyAction.findMany({ where: { scope: "INDIVIDUAL", ...memberFilter(scope) }, orderBy: { createdAt: "desc" }, take: limit });
  }

  listShop(scope, limit, options = {}) {
    return this.db(options).historyAction.findMany({ where: { scope: "SHOP", ...shopFilter(scope) }, orderBy: { createdAt: "desc" }, take: limit });
  }

  /** An action the requester may see: their own individual one, or one of their shop. */
  findVisible(scope, id, options = {}) {
    const { shopId, userId } = memberFilter(scope);
    return this.db(options).historyAction.findFirst({
      where: { id, shopId, OR: [{ scope: "INDIVIDUAL", userId }, { scope: "SHOP" }] },
    });
  }

  /** Actions of the same stream still in effect, made after `action`. */
  listActiveAfter(action, options = {}) {
    return this.db(options).historyAction.findMany({ where: { ...this.streamOf(action), undoneAt: null, createdAt: { gt: action.createdAt } }, orderBy: { createdAt: "desc" } });
  }

  /** The author's own actions of the same stream still in effect, from `action` on, newest first. */
  listActiveFromByAuthor(action, options = {}) {
    return this.db(options).historyAction.findMany({
      where: { ...this.streamOf(action), userId: action.userId, undoneAt: null, createdAt: { gte: action.createdAt } },
      orderBy: { createdAt: "desc" },
    });
  }

  markUndone(ids, options = {}) {
    return this.db(options).historyAction.updateMany({ where: { id: { in: ids }, undoneAt: null }, data: { undoneAt: new Date() } });
  }
}

export default new HistoryDao();
