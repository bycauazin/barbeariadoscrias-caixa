import type { DaoOptions } from "../database/types.ts";
import { IndividualDao, memberFilter, type Scope } from "./ScopedDao.ts";

/** A barber's own clients (individual: another partner never finds them). */
class ClientDao extends IndividualDao<"client"> {
  constructor() {
    super("client");
  }

  /** Same name, whatever the case (one client per name per barber). */
  findByName(scope: Scope, name: string, options: DaoOptions = {}) {
    return this.model(options).findFirst({ where: { ...memberFilter(scope), name: { equals: name, mode: "insensitive" } } });
  }

  list(scope: Scope, options: DaoOptions = {}) {
    return this.model(options).findMany({ orderBy: { name: "asc" }, select: { id: true, name: true }, where: memberFilter(scope) });
  }
}

export default new ClientDao();
