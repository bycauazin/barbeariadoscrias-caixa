import type { Prisma } from "@prisma/client";
import { prisma } from "../database/prisma.ts";
import type { DaoOptions, Tx } from "../database/types.ts";
import { tracked } from "../shared/history.ts";
import { shopFilter, type ShopScope } from "./ScopedDao.ts";

/**
 * The shop row itself. Reads and writes go through the member's `scope`, so a
 * partner only ever reaches their own shop. Creating and deleting a shop are
 * not partner actions (sign-up approval, last partner leaving, admin).
 */
class ShopDao {
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  model(options: DaoOptions = {}) {
    return tracked(this.db(options).shop, "shop");
  }

  find(scope: ShopScope, options: DaoOptions = {}) {
    return this.db(options).shop.findUnique({ where: { id: shopFilter(scope).shopId } });
  }

  /** Name and city (recorded in the shop's history). */
  update(scope: ShopScope, data: Prisma.ShopUpdateInput, options: DaoOptions = {}) {
    return this.model(options).update({ where: { id: shopFilter(scope).shopId }, data });
  }

  /** Locks the shop row until the transaction ends: joins are counted one at a time. */
  async lock(shopId: string, options: { tx: Tx }): Promise<void> {
    await options.tx.$queryRaw`SELECT id FROM shops WHERE id = ${shopId}::uuid FOR UPDATE`;
  }

  // ───── Not partner actions ─────

  create(data: Prisma.ShopUncheckedCreateInput, options: DaoOptions = {}) {
    return this.db(options).shop.create({ data });
  }

  deleteById(id: string, options: DaoOptions = {}) {
    return this.db(options).shop.deleteMany({ where: { id } });
  }

  /** Platform admin: every shop with how many partners it has. Names only, never amounts. */
  listForAdmin(options: DaoOptions = {}) {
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
