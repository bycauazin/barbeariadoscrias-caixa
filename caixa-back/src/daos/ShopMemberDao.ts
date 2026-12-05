import { prisma } from "../database/prisma.ts";
import type { DaoOptions, Tx } from "../database/types.ts";

/**
 * Partners of a shop. A user has at most one active membership (partial
 * unique index in SQL), so "my shop" always comes from the session's user.
 */
class ShopMemberDao {
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  /** The user's active membership with its shop, or null. */
  findActiveByUser(userId: string, options: DaoOptions = {}) {
    return this.db(options).shopMember.findFirst({
      where: { userId, leftAt: null },
      include: { shop: { select: { id: true, name: true, city: true, timezone: true } } },
    });
  }

  /** Active partners: id, name and when they joined. Never anything else about them. */
  listActive(shopId: string, options: DaoOptions = {}) {
    return this.db(options).shopMember.findMany({
      where: { shopId, leftAt: null },
      orderBy: { joinedAt: "asc" },
      select: { joinedAt: true, user: { select: { id: true, name: true } } },
    });
  }

  /** True when the user was ever a partner of any shop (active or after leaving). */
  async hasAny(userId: string, options: DaoOptions = {}): Promise<boolean> {
    return (await this.db(options).shopMember.count({ where: { userId } })) > 0;
  }

  /** Every partner the shop ever had (also who left), with the dates, for splitting an expense of a given day. */
  listAllWithDates(shopId: string, options: DaoOptions = {}) {
    return this.db(options).shopMember.findMany({
      where: { shopId },
      orderBy: { joinedAt: "asc" },
      select: { joinedAt: true, leftAt: true, user: { select: { id: true, name: true } } },
    });
  }

  /** Sets `left_at` on the user's active membership ("sair da barbearia"). */
  leave(shopId: string, userId: string, options: DaoOptions = {}) {
    return this.db(options).shopMember.updateMany({ where: { shopId, userId, leftAt: null }, data: { leftAt: new Date() } });
  }

  countActive(shopId: string, options: DaoOptions = {}) {
    return this.db(options).shopMember.count({ where: { shopId, leftAt: null } });
  }

  create(shopId: string, userId: string, options: DaoOptions = {}) {
    return this.db(options).shopMember.create({ data: { shopId, userId } });
  }
}

export default new ShopMemberDao();
