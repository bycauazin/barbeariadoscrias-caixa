import type { DaoOptions, Tx } from "../database/types.ts";
import { IndividualDao, memberFilter, type Scope } from "./ScopedDao.ts";

/** A barber's own clients (individual: another partner never finds them). */
class ClientDao extends IndividualDao<"client"> {
  constructor() {
    super("client");
  }

  findByName(scope: Scope, name: string, options: DaoOptions = {}) {
    return this.model(options).findMany({ where: { ...memberFilter(scope), name: { equals: name, mode: "insensitive" } }, take: 2 });
  }

  /** Serialize lookup-or-create for older callers that still send a name. */
  async lockName(scope: Scope, name: string, tx: Tx): Promise<void> {
    const { shopId, userId } = memberFilter(scope);
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended('client:' || ${shopId} || ':' || ${userId} || ':' || lower(${name}), 0))`;
  }

  list(scope: Scope, options: DaoOptions = {}) {
    return this.model(options).findMany({ orderBy: [{ name: "asc" }, { number: "asc" }], select: { id: true, name: true, number: true, note: true, phone: true }, where: memberFilter(scope) });
  }

  /** Every client of the barber with this name (any case): who a new namesake must be told apart from. */
  namesakes(scope: Scope, name: string, options: DaoOptions = {}) {
    return this.model(options).findMany({ where: { ...memberFilter(scope), name: { equals: name, mode: "insensitive" } }, select: { id: true, name: true, number: true, note: true } });
  }

  /** The barber's client with this WhatsApp, if any. */
  findByPhone(scope: Scope, phone: string, options: DaoOptions = {}) {
    return this.model(options).findFirst({ where: { ...memberFilter(scope), phone }, select: { id: true, name: true, number: true, note: true } });
  }
}

export default new ClientDao();
