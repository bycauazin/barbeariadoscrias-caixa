import type { Prisma } from "@prisma/client";
import { prisma } from "../database/prisma.ts";
import type { DaoOptions, FindManyArgs, ModelKey, NewRow, Row, RowChanges, Tx, Where } from "../database/types.ts";
import { tracked } from "../shared/history.ts";

/** The delegate methods the base calls (it does not know its model; subclasses get exact types from `model()`). */
type AnyDelegate = {
  findFirst(args: object): Promise<unknown>;
  findMany(args: object): Promise<unknown>;
  count(args: object): Promise<number>;
  create(args: object): Promise<unknown>;
  update(args: object): Promise<unknown>;
  updateMany(args: object): Promise<Prisma.BatchPayload>;
  delete(args: object): Promise<unknown>;
  deleteMany(args: object): Promise<Prisma.BatchPayload>;
};

/**
 * Base for tables owned by one user only, outside any shop (account data such
 * as audit logs). They have `user_id` and a composite unique `(id, user_id)`.
 * Every method takes the owner's `userId`, so a record of another user can
 * never be read or changed through a DAO. Shop data uses ScopedDao instead.
 *
 * All methods accept `options = { tx }` to run inside a transaction opened
 * by a Service with `withTransaction`.
 */
export class BaseDao<K extends ModelKey> {
  readonly delegate: K;

  constructor(delegate: K) {
    this.delegate = delegate;
  }

  /** Prisma client (or transaction client) for this call. */
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  /** The model delegate; inside a request that changes money data, its writes go to the Histórico. */
  model(options: DaoOptions = {}): Tx[K] {
    return tracked(this.db(options)[this.delegate], this.delegate);
  }

  private any(options: DaoOptions): AnyDelegate {
    return this.model(options) as unknown as AnyDelegate;
  }

  /** Runs `fn(tx)` in a database transaction (all-or-nothing). */
  withTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }

  findOwned(userId: string, id: string, options: DaoOptions = {}): Promise<Row<K> | null> {
    return this.any(options).findFirst({ where: { id, userId } }) as Promise<Row<K> | null>;
  }

  findAllOwned(userId: string, args: FindManyArgs<K> = {}, options: DaoOptions = {}): Promise<Row<K>[]> {
    return this.any(options).findMany({ ...args, where: { ...args.where, userId } }) as Promise<Row<K>[]>;
  }

  countOwned(userId: string, where: Where<K> = {}, options: DaoOptions = {}): Promise<number> {
    return this.any(options).count({ where: { ...where, userId } });
  }

  create(userId: string, data: NewRow<K, "userId">, options: DaoOptions = {}): Promise<Row<K>> {
    return this.any(options).create({ data: { ...data, userId } }) as Promise<Row<K>>;
  }

  /** Update through the composite key: the WHERE clause itself guarantees ownership. */
  updateOwned(userId: string, id: string, data: RowChanges<K>, options: DaoOptions = {}): Promise<Row<K>> {
    return this.any(options).update({ where: { id_userId: { id, userId } }, data }) as Promise<Row<K>>;
  }

  updateManyOwned(userId: string, where: Where<K>, data: RowChanges<K>, options: DaoOptions = {}): Promise<Prisma.BatchPayload> {
    return this.any(options).updateMany({ where: { ...where, userId }, data });
  }

  deleteOwned(userId: string, id: string, options: DaoOptions = {}): Promise<Row<K>> {
    return this.any(options).delete({ where: { id_userId: { id, userId } } }) as Promise<Row<K>>;
  }

  deleteManyOwned(userId: string, where: Where<K>, options: DaoOptions = {}): Promise<Prisma.BatchPayload> {
    return this.any(options).deleteMany({ where: { ...where, userId } });
  }
}
