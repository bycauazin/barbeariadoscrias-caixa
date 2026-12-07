import type { Prisma } from "@prisma/client";
import { prisma } from "../database/prisma.ts";
import type { DaoOptions, Tx } from "../database/types.ts";

/** "Links de cadastro" made by platform admins. `id` is the token's HMAC (see secrets.inviteDigest). */
class SignupInviteDao {
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  findById(id: string, options: DaoOptions = {}) {
    return this.db(options).signupInvite.findUnique({ where: { id } });
  }

  create(data: Prisma.SignupInviteUncheckedCreateInput, options: DaoOptions = {}) {
    return this.db(options).signupInvite.create({ data });
  }

  /** The latest links, with who used each one (for the admin screen). */
  listRecent(take: number, options: DaoOptions = {}) {
    return this.db(options).signupInvite.findMany({
      orderBy: { createdAt: "desc" },
      take,
      include: { createdBy: { select: { name: true } }, usedBy: { select: { name: true, email: true, emailVerifiedAt: true } } },
    });
  }

  /** A link with the account that used it (to cancel a sign-up whose e-mail was never confirmed). */
  findWithUser(id: string, options: DaoOptions = {}) {
    return this.db(options).signupInvite.findUnique({ where: { id }, include: { usedBy: { select: { id: true, role: true, emailVerifiedAt: true } } } });
  }

  deleteById(id: string, options: DaoOptions = {}) {
    return this.db(options).signupInvite.delete({ where: { id } });
  }

  /** Cancels a link nobody used yet. Returns true when it did. */
  async deleteUnused(id: string, options: DaoOptions = {}): Promise<boolean> {
    const { count } = await this.db(options).signupInvite.deleteMany({ where: { id, usedAt: null } });
    return count === 1;
  }

  /** Uses the link for `userId` if it is still open; the conditional update decides a race. */
  async claim(id: string, userId: string, options: DaoOptions = {}): Promise<boolean> {
    const { count } = await this.db(options).signupInvite.updateMany({
      where: { id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date(), usedById: userId },
    });
    return count === 1;
  }
}

export default new SignupInviteDao();
