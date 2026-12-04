import type { Prisma } from "@prisma/client";
import { prisma } from "../database/prisma.ts";
import type { DaoOptions, FindManyArgs, ModelKey, NewRow, Row, RowChanges, Tx, Where } from "../database/types.ts";
import { tracked } from "../shared/history.ts";
import type { Scope, ShopScope } from "../shared/scope.ts";

/**
 * Bases for the shop's data. Every method takes the request's `scope`
 * (`req.scope`, built by `requireShopMember` from the session, never from the
 * body, the URL or the bot) and puts it in the WHERE clause itself:
 *
 * - `IndividualDao`: a barber's own rows (`shop_id` AND `user_id`). Another
 *   partner's row is simply not found → 404.
 * - `ShopDataDao`: the shop's rows (`shop_id`): service list, shared bills.
 *
 * A missing scope does not compile (the parameter is required and typed); a
 * missing or partial one at run time throws (fails closed) instead of running
 * a query without the filter. Tables must have the composite unique the
 * `where` below uses: `(id, shop_id, user_id)` or `(id, shop_id)`.
 */

export type { Scope, ShopScope } from "../shared/scope.ts";

export class MissingScopeError extends Error {
  constructor(what: string) {
    super(`DAO called without ${what}: refusing to query unfiltered.`);
    this.name = "MissingScopeError";
  }
}

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0;

export function shopFilter(scope: ShopScope): { shopId: string } {
  // Checked at run time too: JavaScript callers, `as` casts and tests can still pass anything.
  const s: Partial<ShopScope> | null | undefined = scope;
  if (!s || !isId(s.shopId)) throw new MissingScopeError("shopId");
  return { shopId: s.shopId };
}

export function memberFilter(scope: Scope): { shopId: string; userId: string } {
  const { shopId } = shopFilter(scope);
  const userId: unknown = scope.userId;
  if (!isId(userId)) throw new MissingScopeError("userId");
  return { shopId, userId };
}

/**
 * The delegate methods the bases call. Prisma types each model's delegate on
 * its own and the base does not know which model it serves, so it sees them
 * through this shape; subclasses get the exact types from `model()`.
 */
type AnyDelegate = {
  findFirst(args: object): Promise<unknown>;
  findMany(args: object): Promise<unknown>;
  count(args: object): Promise<number>;
  create(args: object): Promise<unknown>;
  createMany(args: object): Promise<Prisma.BatchPayload>;
  update(args: object): Promise<unknown>;
  updateMany(args: object): Promise<Prisma.BatchPayload>;
  delete(args: object): Promise<unknown>;
  deleteMany(args: object): Promise<Prisma.BatchPayload>;
};

abstract class ScopedBase<K extends ModelKey> {
  readonly delegate: K;

  constructor(delegate: K) {
    this.delegate = delegate;
  }

  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  /** The Prisma delegate of this table. Inside a request that changes data, the writes go to the Histórico. */
  model(options: DaoOptions = {}): Tx[K] {
    return tracked(this.db(options)[this.delegate], this.delegate);
  }

  protected any(options: DaoOptions): AnyDelegate {
    return this.model(options) as unknown as AnyDelegate;
  }
}

/** A barber's own rows: filtered by shop AND user. */
export class IndividualDao<K extends ModelKey> extends ScopedBase<K> {
  filter(scope: Scope): { shopId: string; userId: string } {
    return memberFilter(scope);
  }

  /** Composite unique key `(id, shop_id, user_id)`. */
  key(scope: Scope, id: string) {
    return { id_shopId_userId: { id, ...memberFilter(scope) } };
  }

  find(scope: Scope, id: string, options: DaoOptions = {}): Promise<Row<K> | null> {
    return this.any(options).findFirst({ where: { id, ...memberFilter(scope) } }) as Promise<Row<K> | null>;
  }

  findAll(scope: Scope, args: FindManyArgs<K> = {}, options: DaoOptions = {}): Promise<Row<K>[]> {
    return this.any(options).findMany({ ...args, where: { ...args.where, ...memberFilter(scope) } }) as Promise<Row<K>[]>;
  }

  count(scope: Scope, where: Where<K> = {}, options: DaoOptions = {}): Promise<number> {
    return this.any(options).count({ where: { ...where, ...memberFilter(scope) } });
  }

  create(scope: Scope, data: NewRow<K, "shopId" | "userId">, options: DaoOptions = {}): Promise<Row<K>> {
    return this.any(options).create({ data: { ...data, ...memberFilter(scope) } }) as Promise<Row<K>>;
  }

  /** Several rows at once (recorded one by one in the Histórico). */
  createMany(scope: Scope, rows: NewRow<K, "shopId" | "userId">[], options: DaoOptions = {}): Promise<Prisma.BatchPayload> {
    return this.any(options).createMany({ data: rows.map((data) => ({ ...data, ...memberFilter(scope) })) });
  }

  update(scope: Scope, id: string, data: RowChanges<K>, options: DaoOptions = {}): Promise<Row<K>> {
    return this.any(options).update({ where: this.key(scope, id), data }) as Promise<Row<K>>;
  }

  updateMany(scope: Scope, where: Where<K>, data: RowChanges<K>, options: DaoOptions = {}): Promise<Prisma.BatchPayload> {
    return this.any(options).updateMany({ where: { ...where, ...memberFilter(scope) }, data });
  }

  delete(scope: Scope, id: string, options: DaoOptions = {}): Promise<Row<K>> {
    return this.any(options).delete({ where: this.key(scope, id) }) as Promise<Row<K>>;
  }

  deleteMany(scope: Scope, where: Where<K>, options: DaoOptions = {}): Promise<Prisma.BatchPayload> {
    return this.any(options).deleteMany({ where: { ...where, ...memberFilter(scope) } });
  }
}

/** The shop's rows (seen by every active partner): filtered by shop. */
export class ShopDataDao<K extends ModelKey> extends ScopedBase<K> {
  filter(scope: ShopScope): { shopId: string } {
    return shopFilter(scope);
  }

  /** Composite unique key `(id, shop_id)`. */
  key(scope: ShopScope, id: string) {
    return { id_shopId: { id, ...shopFilter(scope) } };
  }

  find(scope: ShopScope, id: string, options: DaoOptions = {}): Promise<Row<K> | null> {
    return this.any(options).findFirst({ where: { id, ...shopFilter(scope) } }) as Promise<Row<K> | null>;
  }

  findAll(scope: ShopScope, args: FindManyArgs<K> = {}, options: DaoOptions = {}): Promise<Row<K>[]> {
    return this.any(options).findMany({ ...args, where: { ...args.where, ...shopFilter(scope) } }) as Promise<Row<K>[]>;
  }

  count(scope: ShopScope, where: Where<K> = {}, options: DaoOptions = {}): Promise<number> {
    return this.any(options).count({ where: { ...where, ...shopFilter(scope) } });
  }

  create(scope: ShopScope, data: NewRow<K, "shopId">, options: DaoOptions = {}): Promise<Row<K>> {
    return this.any(options).create({ data: { ...data, ...shopFilter(scope) } }) as Promise<Row<K>>;
  }

  /** Several rows at once (recorded one by one in the Histórico). */
  createMany(scope: ShopScope, rows: NewRow<K, "shopId">[], options: DaoOptions = {}): Promise<Prisma.BatchPayload> {
    return this.any(options).createMany({ data: rows.map((data) => ({ ...data, ...shopFilter(scope) })) });
  }

  update(scope: ShopScope, id: string, data: RowChanges<K>, options: DaoOptions = {}): Promise<Row<K>> {
    return this.any(options).update({ where: this.key(scope, id), data }) as Promise<Row<K>>;
  }

  updateMany(scope: ShopScope, where: Where<K>, data: RowChanges<K>, options: DaoOptions = {}): Promise<Prisma.BatchPayload> {
    return this.any(options).updateMany({ where: { ...where, ...shopFilter(scope) }, data });
  }

  delete(scope: ShopScope, id: string, options: DaoOptions = {}): Promise<Row<K>> {
    return this.any(options).delete({ where: this.key(scope, id) }) as Promise<Row<K>>;
  }

  deleteMany(scope: ShopScope, where: Where<K>, options: DaoOptions = {}): Promise<Prisma.BatchPayload> {
    return this.any(options).deleteMany({ where: { ...where, ...shopFilter(scope) } });
  }
}
