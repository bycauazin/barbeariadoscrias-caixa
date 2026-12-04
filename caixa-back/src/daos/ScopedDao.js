import { prisma } from "../database/prisma.js";
import { tracked } from "../shared/history.js";

/**
 * Bases for the shop's data. Every method takes the request's `scope`
 * (`req.scope`, built by `requireShopMember` from the session, never from the
 * body, the URL or the bot) and puts it in the WHERE clause itself:
 *
 * - `IndividualDao`: a barber's own rows (`shop_id` AND `user_id`). Another
 *   partner's row is simply not found → 404.
 * - `ShopDataDao`: the shop's rows (`shop_id`): service list, shared bills.
 *
 * A missing or partial scope throws (fails closed) instead of running a query
 * without the filter. Tables must have the composite unique the `where`
 * below uses: `(id, shop_id, user_id)` or `(id, shop_id)`.
 */

/** @typedef {{ shopId: string, userId: string }} Scope */

export class MissingScopeError extends Error {
  constructor(what) {
    super(`DAO called without ${what}: refusing to query unfiltered.`);
    this.name = "MissingScopeError";
  }
}

const isId = (v) => typeof v === "string" && v.length > 0;

/** @returns {{ shopId: string }} */
export function shopFilter(scope) {
  if (!scope || !isId(scope.shopId)) throw new MissingScopeError("shopId");
  return { shopId: scope.shopId };
}

/** @returns {{ shopId: string, userId: string }} */
export function memberFilter(scope) {
  const { shopId } = shopFilter(scope);
  if (!isId(scope.userId)) throw new MissingScopeError("userId");
  return { shopId, userId: scope.userId };
}

class ScopedBase {
  /** @param {string} delegate Prisma model delegate name */
  constructor(delegate) {
    this.delegate = delegate;
  }

  db(options = {}) {
    return options.tx ?? prisma;
  }

  /** Inside a request that changes data, the writes go to the Histórico. */
  model(options = {}) {
    return tracked(this.db(options)[this.delegate], this.delegate);
  }
}

/** A barber's own rows: filtered by shop AND user. */
export class IndividualDao extends ScopedBase {
  filter(scope) {
    return memberFilter(scope);
  }

  /** Composite unique key `(id, shop_id, user_id)`. */
  key(scope, id) {
    return { id_shopId_userId: { id, ...memberFilter(scope) } };
  }

  find(scope, id, options = {}) {
    return this.model(options).findFirst({ where: { id, ...memberFilter(scope) } });
  }

  findAll(scope, args = {}, options = {}) {
    return this.model(options).findMany({ ...args, where: { ...args.where, ...memberFilter(scope) } });
  }

  count(scope, where = {}, options = {}) {
    return this.model(options).count({ where: { ...where, ...memberFilter(scope) } });
  }

  create(scope, data, options = {}) {
    return this.model(options).create({ data: { ...data, ...memberFilter(scope) } });
  }

  /** Several rows at once (recorded one by one in the Histórico). */
  createMany(scope, rows, options = {}) {
    return this.model(options).createMany({ data: rows.map((data) => ({ ...data, ...memberFilter(scope) })) });
  }

  update(scope, id, data, options = {}) {
    return this.model(options).update({ where: this.key(scope, id), data });
  }

  updateMany(scope, where, data, options = {}) {
    return this.model(options).updateMany({ where: { ...where, ...memberFilter(scope) }, data });
  }

  delete(scope, id, options = {}) {
    return this.model(options).delete({ where: this.key(scope, id) });
  }

  deleteMany(scope, where, options = {}) {
    return this.model(options).deleteMany({ where: { ...where, ...memberFilter(scope) } });
  }
}

/** The shop's rows (seen by every active partner): filtered by shop. */
export class ShopDataDao extends ScopedBase {
  filter(scope) {
    return shopFilter(scope);
  }

  /** Composite unique key `(id, shop_id)`. */
  key(scope, id) {
    return { id_shopId: { id, ...shopFilter(scope) } };
  }

  find(scope, id, options = {}) {
    return this.model(options).findFirst({ where: { id, ...shopFilter(scope) } });
  }

  findAll(scope, args = {}, options = {}) {
    return this.model(options).findMany({ ...args, where: { ...args.where, ...shopFilter(scope) } });
  }

  count(scope, where = {}, options = {}) {
    return this.model(options).count({ where: { ...where, ...shopFilter(scope) } });
  }

  create(scope, data, options = {}) {
    return this.model(options).create({ data: { ...data, ...shopFilter(scope) } });
  }

  /** Several rows at once (recorded one by one in the Histórico). */
  createMany(scope, rows, options = {}) {
    return this.model(options).createMany({ data: rows.map((data) => ({ ...data, ...shopFilter(scope) })) });
  }

  update(scope, id, data, options = {}) {
    return this.model(options).update({ where: this.key(scope, id), data });
  }

  updateMany(scope, where, data, options = {}) {
    return this.model(options).updateMany({ where: { ...where, ...shopFilter(scope) }, data });
  }

  delete(scope, id, options = {}) {
    return this.model(options).delete({ where: this.key(scope, id) });
  }

  deleteMany(scope, where, options = {}) {
    return this.model(options).deleteMany({ where: { ...where, ...shopFilter(scope) } });
  }
}
