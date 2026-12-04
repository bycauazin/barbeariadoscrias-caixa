import type { Prisma } from "@prisma/client";
import { prisma } from "../database/prisma.ts";
import type { DaoOptions, Tx } from "../database/types.ts";

/** "Convidar sócio" links. `id` is the invite token's HMAC (see secrets.inviteDigest). */
class ShopInviteDao {
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  findById(id: string, options: DaoOptions = {}) {
    return this.db(options).shopInvite.findUnique({
      where: { id },
      include: { shop: { select: { id: true, name: true, city: true } }, createdBy: { select: { demoExpiresAt: true } } },
    });
  }

  /** The shop's open invite (not used, not expired), with who created it. */
  findOpen(shopId: string, options: DaoOptions = {}) {
    return this.db(options).shopInvite.findFirst({
      where: { shopId, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { expiresAt: true, createdAt: true, createdBy: { select: { name: true } } },
    });
  }

  /** Removes the shop's unused invites (a new link replaces the old one; "cancelar convite"). */
  deleteUnused(shopId: string, options: DaoOptions = {}) {
    return this.db(options).shopInvite.deleteMany({ where: { shopId, usedAt: null } });
  }

  create(data: Prisma.ShopInviteUncheckedCreateInput, options: DaoOptions = {}) {
    return this.db(options).shopInvite.create({ data });
  }

  /**
   * Uses the invite for `userId` if it is still open. The conditional update
   * decides who gets it when two requests race. Returns true when it did.
   */
  async claim(id: string, userId: string, options: DaoOptions = {}): Promise<boolean> {
    const { count } = await this.db(options).shopInvite.updateMany({
      where: { id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date(), usedById: userId },
    });
    return count === 1;
  }

  /** The invite a sign-up claimed and has not turned into a membership yet (joined when the e-mail is confirmed). */
  findClaimedBy(userId: string, options: DaoOptions = {}) {
    return this.db(options).shopInvite.findFirst({ where: { usedById: userId }, orderBy: { usedAt: "desc" } });
  }
}

export default new ShopInviteDao();
