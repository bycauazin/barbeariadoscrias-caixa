import type { Prisma } from "@prisma/client";
import AuditLogDao from "../daos/AuditLogDao.ts";
import type { DaoOptions } from "../database/types.ts";

export type AuditEntry = {
  userId: string;
  shopId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
};

class AuditService {
  /**
   * Appends an entry to the audit trail. Pass `{ tx }` so the entry is
   * committed atomically with the change it describes. `metadata` holds small,
   * non-sensitive context (before/after values) — never passwords or tokens.
   */
  record(entry: AuditEntry, options: DaoOptions = {}) {
    return AuditLogDao.create(
      entry.userId,
      { shopId: entry.shopId ?? null, action: entry.action, entityType: entry.entityType, entityId: entry.entityId ?? null, metadata: entry.metadata },
      options,
    );
  }
}

export default new AuditService();
