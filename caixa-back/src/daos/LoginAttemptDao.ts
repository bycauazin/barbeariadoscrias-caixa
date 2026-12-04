import { prisma } from "../database/prisma.ts";
import type { DaoOptions, Tx } from "../database/types.ts";

/** Login attempts used for rate limiting. */
class LoginAttemptDao {
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  create({ identifier, ipAddress, success }: { identifier: string; ipAddress: string | null; success: boolean }, options: DaoOptions = {}) {
    return this.db(options).loginAttempt.create({ data: { identifier, ipAddress, success } });
  }

  countFailuresByIdentifier(identifier: string, since: Date, options: DaoOptions = {}) {
    return this.db(options).loginAttempt.count({ where: { identifier, success: false, createdAt: { gte: since } } });
  }

  countFailuresByIp(ipAddress: string, since: Date, options: DaoOptions = {}) {
    return this.db(options).loginAttempt.count({ where: { ipAddress, success: false, createdAt: { gte: since } } });
  }

  deleteOlderThan(date: Date, options: DaoOptions = {}) {
    return this.db(options).loginAttempt.deleteMany({ where: { createdAt: { lt: date } } });
  }
}

export default new LoginAttemptDao();
