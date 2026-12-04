import { prisma } from "../database/prisma.js";
import { tracked } from "../shared/history.js";
import { shopFilter } from "./ScopedDao.js";

/**
 * The shop row itself. Reads and writes go through the member's `scope`, so a
 * partner only ever reaches their own shop. Creating and deleting a shop are
 * not partner actions (sign-up approval, last partner leaving, admin).
 */
class ShopDao {
  db(options = {}) {
    return options.tx ?? prisma;
  }

  model(options = {}) {
    return tracked(this.db(options).shop, "shop");
  }

  find(scope, options = {}) {
    return this.db(options).shop.findUnique({ where: { id: shopFilter(scope).shopId } });
  }

  /** Name and city (recorded in the shop's history). */
  update(scope, data, options = {}) {
    return this.model(options).update({ where: { id: shopFilter(scope).shopId }, data });
  }

  /** Locks the shop row until the transaction ends: joins are counted one at a time. */
  async lock(shopId, options) {
    await options.tx.$queryRaw`SELECT id FROM shops WHERE id = ${shopId}::uuid FOR UPDATE`;
  }

  // ───── Not partner actions ─────

  create(data, options = {}) {
    return this.db(options).shop.create({ data });
  }

  deleteById(id, options = {}) {
    return this.db(options).shop.deleteMany({ where: { id } });
  }

  /** Platform admin: every shop with how many partners it has. Names only, never amounts. */
  listForAdmin(options = {}) {
    return this.db(options).shop.findMany({
      where: { members: { some: { user: { demoExpiresAt: null } } } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        city: true,
        createdAt: true,
        members: { where: { leftAt: null }, orderBy: { joinedAt: "asc" }, select: { joinedAt: true, user: { select: { id: true, name: true, email: true } } } },
      },
    });
  }
}

export default new ShopDao();
