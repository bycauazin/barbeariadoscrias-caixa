import type { AuthTokenPurpose, Prisma } from "@prisma/client";
import { prisma } from "../database/prisma.ts";
import type { DaoOptions, Tx } from "../database/types.ts";

/** One-time e-mail link tokens, stored by HMAC. Looked up by token, not by owner. */
class AuthTokenDao {
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  create(data: Prisma.AuthTokenUncheckedCreateInput, options: DaoOptions = {}) {
    return this.db(options).authToken.create({ data });
  }

  findById(id: string, options: DaoOptions = {}) {
    return this.db(options).authToken.findUnique({ where: { id } });
  }

  /** Returns how many rows were deleted (1 = this call used the token). */
  async deleteById(id: string, options: DaoOptions = {}): Promise<number> {
    const { count } = await this.db(options).authToken.deleteMany({ where: { id } });
    return count;
  }

  deleteByUser(userId: string, purpose?: AuthTokenPurpose | null, options: DaoOptions = {}) {
    return this.db(options).authToken.deleteMany({ where: { userId, ...(purpose ? { purpose } : {}) } });
  }

  deleteExpired(options: DaoOptions = {}) {
    return this.db(options).authToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  }
}

export default new AuthTokenDao();
