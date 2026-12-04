import { BaseDao } from "./BaseDao.ts";

/** Append-only audit trail. */
class AuditLogDao extends BaseDao<"auditLog"> {
  constructor() {
    super("auditLog");
  }
}

export default new AuditLogDao();
