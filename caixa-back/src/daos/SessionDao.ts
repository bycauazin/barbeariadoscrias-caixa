import type { Prisma } from "@prisma/client";
import { prisma } from "../database/prisma.ts";
import type { DaoOptions, Tx } from "../database/types.ts";

const SESSION_USER_FIELDS = {
  id: true,
  email: true,
  name: true,
  role: true,
  onboardingCompletedAt: true,
  twoFactorEnabledAt: true,
  createdAt: true,
  demoExpiresAt: true,
} satisfies Prisma.UserSelect;

/** The signed-in user as every request sees it (`req.auth.user`): safe fields only. */
export type SessionUser = Prisma.UserGetPayload<{ select: typeof SESSION_USER_FIELDS }>;

/** Server-side sessions, stored by token hash. */
class SessionDao {
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  create(data: Prisma.SessionUncheckedCreateInput, options: DaoOptions = {}) {
    return this.db(options).session.create({ data });
  }

  /** Session with the safe user fields (never the password hash). */
  findWithUser(id: string, options: DaoOptions = {}) {
    return this.db(options).session.findUnique({
      where: { id },
      select: { id: true, expiresAt: true, createdAt: true, lastSeenAt: true, user: { select: SESSION_USER_FIELDS } },
    });
  }

  extend(id: string, expiresAt: Date, options: DaoOptions = {}) {
    return this.db(options).session.update({ where: { id }, data: { expiresAt, lastSeenAt: new Date() } });
  }

  touch(id: string, options: DaoOptions = {}) {
    return this.db(options).session.updateMany({ where: { id }, data: { lastSeenAt: new Date() } });
  }

  /** The user's signed-in devices that have not expired, most recent first. */
  listActiveByUser(userId: string, options: DaoOptions = {}) {
    return this.db(options).session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      select: { id: true, createdAt: true, lastSeenAt: true, userAgent: true },
      orderBy: { lastSeenAt: "desc" },
    });
  }

  deleteById(id: string, options: DaoOptions = {}) {
    return this.db(options).session.deleteMany({ where: { id } });
  }

  /** Deletes one session only if it belongs to the user. Returns the count (0 or 1). */
  async deleteOwned(userId: string, id: string, options: DaoOptions = {}): Promise<number> {
    const { count } = await this.db(options).session.deleteMany({ where: { id, userId } });
    return count;
  }

  /** Deletes all sessions of a user, optionally keeping one. Returns the count. */
  async deleteByUser(userId: string, exceptId?: string | null, options: DaoOptions = {}): Promise<number> {
    const { count } = await this.db(options).session.deleteMany({
      where: { userId, ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
    return count;
  }
}

export default new SessionDao();
