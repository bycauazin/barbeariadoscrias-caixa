import { prisma } from "./prisma.ts";
import type { Tx } from "./types.ts";

/**
 * Runs `fn(tx)` inside a database transaction: everything commits together
 * or nothing does. Services pass `{ tx }` to every DAO call made inside.
 */
export function withTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn);
}
