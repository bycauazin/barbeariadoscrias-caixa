import type { Prisma } from "@prisma/client";
import { prisma } from "../database/prisma.ts";
import type { DaoOptions, Tx } from "../database/types.ts";

/** Users. Not user-owned (it *is* the owner), so it does not extend BaseDao. */
class UserDao {
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  findById(id: string, options: DaoOptions = {}) {
    return this.db(options).user.findUnique({ where: { id } });
  }

  /** A user that must exist (the session's own, a token's owner: the foreign keys keep them). */
  async getById(id: string, options: DaoOptions = {}) {
    const user = await this.findById(id, options);
    if (!user) throw new Error("User not found.");
    return user;
  }

  /** Includes `passwordHash` — use only for authentication. */
  findByEmail(email: string, options: DaoOptions = {}) {
    return this.db(options).user.findUnique({ where: { email } });
  }

  /** Creates the user together with default settings. */
  createWithSettings(data: Omit<Prisma.UserCreateInput, "settings">, options: DaoOptions = {}) {
    return this.db(options).user.create({ data: { ...data, settings: { create: {} } } });
  }

  updateById(id: string, data: Prisma.UserUpdateInput, options: DaoOptions = {}) {
    return this.db(options).user.update({ where: { id }, data });
  }

  /**
   * Accepts a two-step code only if its time step is newer than the last one
   * used (a code never works twice, even in two requests at once).
   */
  async advanceTwoFactorStep(id: string, step: number, options: DaoOptions = {}): Promise<boolean> {
    const { count } = await this.db(options).user.updateMany({
      where: { id, OR: [{ twoFactorLastStep: null }, { twoFactorLastStep: { lt: step } }] },
      data: { twoFactorLastStep: step },
    });
    return count === 1;
  }

  /** Deletes the user; every table they own goes with it (ON DELETE CASCADE). Use UserService.deleteAccount, which clears their individual history and shop first. */
  deleteById(id: string, options: DaoOptions = {}) {
    return this.db(options).user.delete({ where: { id } });
  }

  // ───── Admin ─────

  /** Real accounts (no demos), waiting for approval first, then newest. No secrets. */
  listReal(options: DaoOptions = {}) {
    return this.db(options).user.findMany({
      where: { demoExpiresAt: null },
      orderBy: [{ approvedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        emailVerifiedAt: true,
        approvedAt: true,
        twoFactorEnabledAt: true,
        pendingShopName: true,
        pendingShopCity: true,
        memberships: { where: { leftAt: null }, select: { shop: { select: { id: true, name: true } } } },
      },
    });
  }

  /** Admins who get the "someone is waiting for approval" e-mail. */
  listAdmins(options: DaoOptions = {}) {
    return this.db(options).user.findMany({ where: { role: "ADMIN", demoExpiresAt: null, approvedAt: { not: null } }, select: { email: true, name: true } });
  }

  /** Lets a waiting account in. Returns null when it does not exist or was already approved. */
  async approve(id: string, options: DaoOptions = {}) {
    const { count } = await this.db(options).user.updateMany({ where: { id, approvedAt: null, demoExpiresAt: null }, data: { approvedAt: new Date() } });
    return count === 1 ? this.findById(id, options) : null;
  }
}

export default new UserDao();
