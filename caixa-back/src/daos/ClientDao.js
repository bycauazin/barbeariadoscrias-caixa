import { IndividualDao, memberFilter } from "./ScopedDao.js";

/** A barber's own clients (individual: another partner never finds them). */
class ClientDao extends IndividualDao {
  constructor() {
    super("client");
  }

  /** Same name, whatever the case (one client per name per barber). */
  findByName(scope, name, options = {}) {
    return this.model(options).findFirst({ where: { ...memberFilter(scope), name: { equals: name, mode: "insensitive" } } });
  }

  list(scope, options = {}) {
    return this.findAll(scope, { orderBy: { name: "asc" }, select: { id: true, name: true } }, options);
  }
}

export default new ClientDao();
