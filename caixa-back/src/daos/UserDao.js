import { prisma } from "../database/prisma.js";

/** Users. Not user-owned (it *is* the owner), so it does not extend BaseDao. */
class UserDao {
  db(options = {}) {
    return options.tx ?? prisma;
  }

  findById(id, options = {}) {
    return this.db(options).user.findUnique({ where: { id } });
  }

  /** Includes `passwordHash` — use only for authentication. */
  findByEmail(email, options = {}) {
    return this.db(options).user.findUnique({ where: { email } });
  }

  /** Creates the user together with default settings. */
  createWithSettings(data, options = {}) {
    return this.db(options).user.create({ data: { ...data, settings: { create: {} } } });
  }

  updateById(id, data, options = {}) {
    return this.db(options).user.update({ where: { id }, data });
  }

  /**
   * Accepts a two-step code only if its time step is newer than the last one
   * used (a code never works twice, even in two requests at once).
   * @returns {Promise<boolean>}
   */
  async advanceTwoFactorStep(id, step, options = {}) {
    const { count } = await this.db(options).user.updateMany({
      where: { id, OR: [{ twoFactorLastStep: null }, { twoFactorLastStep: { lt: step } }] },
      data: { twoFactorLastStep: step },
    });
    return count === 1;
  }

  /** Deletes the user; every table they own goes with it (ON DELETE CASCADE). Use UserService.deleteAccount, which clears their individual history and shop first. */
  deleteById(id, options = {}) {
    return this.db(options).user.delete({ where: { id } });
  }

  // ───── Admin ─────

  /** Real accounts (no demos), waiting for approval first, then newest. No secrets. */
  listReal(options = {}) {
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
  listAdmins(options = {}) {
    return this.db(options).user.findMany({ where: { role: "ADMIN", demoExpiresAt: null, approvedAt: { not: null } }, select: { email: true, name: true } });
  }

  /** Lets a waiting account in. Returns null when it does not exist or was already approved. */
  async approve(id, options = {}) {
    const { count } = await this.db(options).user.updateMany({ where: { id, approvedAt: null, demoExpiresAt: null }, data: { approvedAt: new Date() } });
    return count === 1 ? this.findById(id, options) : null;
  }

}

export default new UserDao();
