import type { HistoryAction, Prisma } from "@prisma/client";
import { prisma } from "../database/prisma.ts";
import type { DaoOptions, Tx } from "../database/types.ts";
import { memberFilter, shopFilter, type Scope } from "./ScopedDao.ts";

/**
 * "Histórico", in two streams:
 * - INDIVIDUAL: the barber's own actions in their shop (only they see them);
 * - SHOP: the shop's actions, by any partner (every partner sees them).
 * Every read takes the request's scope (`req.scope`).
 */
class HistoryDao {
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  create(data: Prisma.HistoryActionUncheckedCreateInput, options: DaoOptions = {}) {
    return this.db(options).historyAction.create({ data });
  }

  /** The stream an action belongs to, as a WHERE clause. */
  streamOf(action: HistoryAction): Prisma.HistoryActionWhereInput {
    return action.scope === "SHOP" ? { scope: "SHOP", shopId: action.shopId } : { scope: "INDIVIDUAL", shopId: action.shopId, userId: action.userId };
  }

  listMine(scope: Scope, limit: number, options: DaoOptions = {}) {
    return this.db(options).historyAction.findMany({ where: { scope: "INDIVIDUAL", ...memberFilter(scope) }, orderBy: { createdAt: "desc" }, take: limit });
  }

  /** The shop's actions; `billsOnly`: just the shared bills (the "mural"). */
  listShop(scope: Scope, limit: number, billsOnly = false, options: DaoOptions = {}) {
    return this.db(options).historyAction.findMany({
      where: { scope: "SHOP", ...shopFilter(scope), ...(billsOnly ? { sharedBills: true } : {}) },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  }

  /** The user's latest individual actions still in effect (the bot's "desfazer"). */
  listMineActive(scope: Scope, limit: number, options: DaoOptions = {}) {
    return this.db(options).historyAction.findMany({ where: { scope: "INDIVIDUAL", ...memberFilter(scope), undoneAt: null }, orderBy: { createdAt: "desc" }, take: limit });
  }

  /** An action the requester may see: their own individual one, or one of their shop. */
  findVisible(scope: Scope, id: string, options: DaoOptions = {}) {
    const { shopId, userId } = memberFilter(scope);
    return this.db(options).historyAction.findFirst({
      where: { id, shopId, OR: [{ scope: "INDIVIDUAL", userId }, { scope: "SHOP" }] },
    });
  }

  /** Actions of the same stream still in effect, made after `action`. */
  listActiveAfter(action: HistoryAction, options: DaoOptions = {}) {
    return this.db(options).historyAction.findMany({ where: { ...this.streamOf(action), undoneAt: null, createdAt: { gt: action.createdAt } }, orderBy: { createdAt: "desc" } });
  }

  /** The author's own actions of the same stream still in effect, from `action` on, newest first. */
  listActiveFromByAuthor(action: HistoryAction, options: DaoOptions = {}) {
    return this.db(options).historyAction.findMany({
      where: { ...this.streamOf(action), userId: action.userId, undoneAt: null, createdAt: { gte: action.createdAt } },
      orderBy: { createdAt: "desc" },
    });
  }

  markUndone(ids: string[], options: DaoOptions = {}) {
    return this.db(options).historyAction.updateMany({ where: { id: { in: ids }, undoneAt: null }, data: { undoneAt: new Date() } });
  }
}

export default new HistoryDao();
