import type { Prisma } from "@prisma/client";

/**
 * Prisma types used across the DAOs and services. Every table shape comes
 * from the generated client (prisma/schema.prisma): nothing here rewrites one.
 */

/** The client inside a transaction, as `withTransaction` hands it out. The client itself also fits. */
export type Tx = Prisma.TransactionClient;

/** Every DAO method takes `{ tx }` to run inside a transaction opened by a service. */
export type DaoOptions = { tx?: Tx | undefined };

/** Delegate names: "user", "session", "appointment"… */
export type ModelKey = Prisma.TypeMap["meta"]["modelProps"];

type Ops<K extends ModelKey> = Prisma.TypeMap["model"][Capitalize<K>]["operations"];

/** One row of a table, as Prisma returns it (no relations). */
export type Row<K extends ModelKey> = Prisma.TypeMap["model"][Capitalize<K>]["payload"]["scalars"];

/** The `where` of a table. */
export type Where<K extends ModelKey> = NonNullable<Ops<K>["findMany"]["args"]["where"]>;

/** Arguments of `findMany` on a table. */
export type FindManyArgs<K extends ModelKey> = Ops<K>["findMany"]["args"];

/** Columns of a new row (scalars only), without the ones a DAO fills itself. */
export type NewRow<K extends ModelKey, Filled extends string = never> = Omit<Exclude<Ops<K>["createMany"]["args"]["data"], readonly unknown[]>, Filled>;

/** Columns an update may change. */
export type RowChanges<K extends ModelKey> = Ops<K>["updateMany"]["args"]["data"];
