import { prisma } from "../database/prisma.js";

/**
 * Partners of a shop. A user has at most one active membership (partial
 * unique index in SQL), so "my shop" always comes from the session's user.
 */
class ShopMemberDao {
  db(options = {}) {
    return options.tx ?? prisma;
  }

  /** The user's active membership with its shop, or null. */
  findActiveByUser(userId, options = {}) {
    return this.db(options).shopMember.findFirst({
      where: { userId, leftAt: null },
      include: { shop: { select: { id: true, name: true, city: true, timezone: true } } },
    });
  }

  /** Active partners: id, name and when they joined. Never anything else about them. */
  listActive(shopId, options = {}) {
    return this.db(options).shopMember.findMany({
      where: { shopId, leftAt: null },
      orderBy: { joinedAt: "asc" },
      select: { joinedAt: true, user: { select: { id: true, name: true } } },
    });
  }

  /** True when the user was ever a partner of any shop (active or after leaving). */
  async hasAny(userId, options = {}) {
    return (await this.db(options).shopMember.count({ where: { userId } })) > 0;
  }

  countActive(shopId, options = {}) {
    return this.db(options).shopMember.count({ where: { shopId, leftAt: null } });
  }

  create(shopId, userId, options = {}) {
    return this.db(options).shopMember.create({ data: { shopId, userId } });
  }
}

export default new ShopMemberDao();
