import { prisma } from "../database/prisma.ts";
import type { DaoOptions, Tx } from "../database/types.ts";

/** Two-step verification recovery codes, stored by HMAC. */
class RecoveryCodeDao {
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  /** Replaces every code of the user with new ones (`ids` are the HMACs). */
  async replaceAll(userId: string, ids: string[], options: DaoOptions = {}): Promise<void> {
    await this.db(options).recoveryCode.deleteMany({ where: { userId } });
    await this.db(options).recoveryCode.createMany({ data: ids.map((id) => ({ id, userId })) });
  }

  /** Uses a code: returns true only for the request that deleted it. */
  async consume(userId: string, id: string, options: DaoOptions = {}): Promise<boolean> {
    const { count } = await this.db(options).recoveryCode.deleteMany({ where: { id, userId } });
    return count === 1;
  }

  countByUser(userId: string, options: DaoOptions = {}) {
    return this.db(options).recoveryCode.count({ where: { userId } });
  }

  deleteByUser(userId: string, options: DaoOptions = {}) {
    return this.db(options).recoveryCode.deleteMany({ where: { userId } });
  }
}

export default new RecoveryCodeDao();
