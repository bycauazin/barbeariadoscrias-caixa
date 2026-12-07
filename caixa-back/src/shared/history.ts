import { AsyncLocalStorage } from "node:async_hooks";
import type { HistoryScope, Prisma } from "@prisma/client";

/**
 * "Histórico" capture: while a request that changes data runs, every write
 * made through a DAO records each touched row before and after. At the end of
 * the request the changes become one HistoryAction (see HistoryService), which
 * can be undone later.
 *
 * Two scopes, never mixed in one action:
 * - INDIVIDUAL: a barber's own data (appointments, clients, Livro da Pimenta). Only they see it.
 * - SHOP: the shop itself, its service list and the shared bills. Every
 *   partner sees it; only the author undoes it.
 * Login, password, sessions, invites and 2FA are never recorded (audit_logs).
 */

/**
 * Prisma delegates whose rows are recorded, and the scope of each. All have an
 * `id` primary key and a `shopId` (the shop itself: its `id`). New tables
 * enter here when their stage is built.
 */
export const TRACKED_MODELS = new Map([
  ["shop", "SHOP"],
  ["service", "SHOP"],
  ["client", "INDIVIDUAL"],
  ["appointment", "INDIVIDUAL"],
  ["appointmentItem", "INDIVIDUAL"],
  ["tabEntry", "INDIVIDUAL"],
  ["tabPayment", "INDIVIDUAL"],
  ["shopExpense", "SHOP"],
  ["expenseShare", "SHOP"],
  ["fixedBill", "SHOP"],
  ["fixedBillSkip", "SHOP"],
  ["settlement", "SHOP"],
] as const satisfies ReadonlyArray<readonly [string, HistoryScope]>);

export type TrackedModel = typeof TRACKED_MODELS extends Map<infer K, unknown> ? K : never;

/** Tables of the shared bills: an action touching them goes to the shop's "mural". */
export const SHARED_BILL_MODELS: ReadonlySet<TrackedModel> = new Set(["shopExpense", "expenseShare", "fixedBill", "fixedBillSkip", "settlement"]);

/** A recorded row, as JSON-able columns. */
export type HistoryRow = Record<string, unknown> & { id: string };

/** One row an action touched: null before = created by it; null after = deleted by it. */
export type Change = { model: TrackedModel; id: string; before: HistoryRow | null; after: HistoryRow | null };

export type HistoryContext = { paused: boolean; scope: HistoryScope | null; changes: Map<string, Change> };

const storage = new AsyncLocalStorage<HistoryContext>();

const isTracked = (model: string): model is TrackedModel => TRACKED_MODELS.has(model as TrackedModel);

/** Thrown when one request writes rows of both scopes: a bug, so the request fails (and rolls back). */
export class MixedHistoryScopeError extends Error {
  constructor(first: HistoryScope, second: HistoryScope) {
    super(`One history action cannot mix scopes (${first} and ${second}).`);
    this.name = "MixedHistoryScopeError";
  }
}

/** Starts recording for the rest of this async flow (one request). */
export function runWithHistory<T>(fn: (context: HistoryContext) => T): T {
  const context: HistoryContext = { paused: false, scope: null, changes: new Map() };
  return storage.run(context, () => fn(context));
}

/** Runs `fn` without recording (automatic work, e.g. filling a month's lines when it is opened). */
export function withoutHistory<T>(fn: () => T): T {
  const context = storage.getStore();
  if (!context) return fn();
  return storage.run({ ...context, paused: true }, fn);
}

function current(): HistoryContext | null {
  const context = storage.getStore();
  return context && !context.paused ? context : null;
}

/** Same row touched twice in one action: keep its first "before" and its last "after". */
function record(context: HistoryContext, model: TrackedModel, id: string, before: HistoryRow | null, after: HistoryRow | null): void {
  const scope = TRACKED_MODELS.get(model) ?? null;
  if (scope && context.scope && context.scope !== scope) throw new MixedHistoryScopeError(context.scope, scope);
  context.scope = scope;
  const key = `${model}:${id}`;
  const previous = context.changes.get(key);
  if (previous) previous.after = after;
  else context.changes.set(key, { model, id, before, after });
}

/** Scope of what the action recorded ("INDIVIDUAL" | "SHOP"), or null when nothing was. */
export function scopeOf(context: HistoryContext): HistoryScope | null {
  return context.scope;
}

/** Changes of the action, without rows created and deleted inside it. */
export function changesOf(context: HistoryContext): Change[] {
  return [...context.changes.values()].filter((c) => c.before !== null || c.after !== null);
}

type Args = { where?: unknown; data?: unknown; skipDuplicates?: boolean };
type Batch = Prisma.BatchPayload;

/**
 * The delegate methods the recorder calls. Prisma types them per model; this
 * wrapper serves every tracked model, so it sees them through this shape.
 */
type AnyDelegate = {
  findUnique(args: Args): Promise<HistoryRow | null>;
  findMany(args: Args): Promise<HistoryRow[]>;
  create(args: Args): Promise<HistoryRow>;
  createManyAndReturn(args: Args): Promise<HistoryRow[]>;
  update(args: Args): Promise<HistoryRow>;
  updateMany(args: Args): Promise<Batch>;
  upsert(args: Args): Promise<HistoryRow>;
  delete(args: Args): Promise<HistoryRow>;
  deleteMany(args: Args): Promise<Batch>;
};

/**
 * Wraps a Prisma model delegate (of the client or of a transaction) so its
 * writes are recorded. Reads pass through untouched. Same type in, same type out.
 */
export function tracked<D extends object>(delegate: D, model: string): D {
  const context = current();
  if (!context || !isTracked(model)) return delegate;
  const target = delegate as unknown as AnyDelegate;
  // A mixed-scope write throws before touching the database.
  const assertScope = () => {
    const scope = TRACKED_MODELS.get(model);
    if (scope && context.scope && context.scope !== scope) throw new MixedHistoryScopeError(context.scope, scope);
  };
  const byId = (id: string) => target.findUnique({ where: { id } });
  const writes: Record<string, (args: Args) => Promise<unknown>> = {
    async create(args) {
      assertScope();
      const row = await target.create(args);
      record(context, model, row.id, null, await byId(row.id));
      return row;
    },
    async createMany(args) {
      assertScope();
      const rows = await target.createManyAndReturn({ data: args.data, ...(args.skipDuplicates ? { skipDuplicates: true } : {}) });
      for (const row of rows) record(context, model, row.id, null, row);
      return { count: rows.length };
    },
    async update(args) {
      assertScope();
      const before = await target.findUnique({ where: args.where });
      const row = await target.update(args);
      record(context, model, row.id, before, await byId(row.id));
      return row;
    },
    async updateMany(args) {
      assertScope();
      const before = await target.findMany({ where: args.where });
      const result = await target.updateMany(args);
      const after = await target.findMany({ where: { id: { in: before.map((r) => r.id) } } });
      for (const b of before) record(context, model, b.id, b, after.find((a) => a.id === b.id) ?? null);
      return result;
    },
    async upsert(args) {
      assertScope();
      const before = await target.findUnique({ where: args.where });
      const row = await target.upsert(args);
      record(context, model, row.id, before, await byId(row.id));
      return row;
    },
    async delete(args) {
      assertScope();
      const before = await target.findUnique({ where: args.where });
      const row = await target.delete(args);
      if (before) record(context, model, before.id, before, null);
      return row;
    },
    async deleteMany(args) {
      assertScope();
      const before = await target.findMany({ where: args.where });
      const result = await target.deleteMany(args);
      for (const b of before) record(context, model, b.id, b, null);
      return result;
    },
  };
  return new Proxy(delegate, {
    get(obj, prop) {
      if (typeof prop === "string" && Object.hasOwn(writes, prop)) return writes[prop];
      const value: unknown = Reflect.get(obj, prop);
      return typeof value === "function" ? value.bind(obj) : value;
    },
  });
}
