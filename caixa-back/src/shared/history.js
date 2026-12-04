import { AsyncLocalStorage } from "node:async_hooks";

/**
 * "Histórico" capture: while a request that changes data runs, every write
 * made through a DAO records each touched row before and after. At the end of
 * the request the changes become one HistoryAction (see HistoryService), which
 * can be undone later.
 *
 * Two scopes, never mixed in one action:
 * - INDIVIDUAL: a barber's own data (appointments, clients). Only they see it.
 * - SHOP: the shop itself, its service list and the shared bills. Every
 *   partner sees it; only the author undoes it.
 * Login, password, sessions, invites and 2FA are never recorded (audit_logs).
 */
const storage = new AsyncLocalStorage();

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
]);

/** Thrown when one request writes rows of both scopes: a bug, so the request fails (and rolls back). */
export class MixedHistoryScopeError extends Error {
  constructor(first, second) {
    super(`One history action cannot mix scopes (${first} and ${second}).`);
    this.name = "MixedHistoryScopeError";
  }
}

/** Starts recording for the rest of this async flow (one request). */
export function runWithHistory(fn) {
  const context = { paused: false, scope: null, changes: new Map() };
  return storage.run(context, () => fn(context));
}

/** Runs `fn` without recording (automatic work, e.g. filling a month's lines when it is opened). */
export function withoutHistory(fn) {
  const context = storage.getStore();
  if (!context) return fn();
  return storage.run({ ...context, paused: true }, fn);
}

function current() {
  const context = storage.getStore();
  return context && !context.paused ? context : null;
}

/** Same row touched twice in one action: keep its first "before" and its last "after". */
function record(context, model, id, before, after) {
  const scope = TRACKED_MODELS.get(model);
  if (context.scope && context.scope !== scope) throw new MixedHistoryScopeError(context.scope, scope);
  context.scope = scope;
  const key = `${model}:${id}`;
  const previous = context.changes.get(key);
  if (previous) previous.after = after;
  else context.changes.set(key, { model, id, before, after });
}

/** Scope of what the action recorded ("INDIVIDUAL" | "SHOP"), or null when nothing was. */
export function scopeOf(context) {
  return context.scope;
}

/** Changes of the action, without rows created and deleted inside it. */
export function changesOf(context) {
  return [...context.changes.values()].filter((c) => c.before !== null || c.after !== null);
}

/**
 * Wraps a Prisma model delegate (of the client or of a transaction) so its
 * writes are recorded. Reads pass through untouched.
 */
export function tracked(delegate, model) {
  const context = current();
  if (!context || !TRACKED_MODELS.has(model)) return delegate;
  // A mixed-scope write throws before touching the database.
  const assertScope = () => {
    const scope = TRACKED_MODELS.get(model);
    if (context.scope && context.scope !== scope) throw new MixedHistoryScopeError(context.scope, scope);
  };
  const byId = (id) => delegate.findUnique({ where: { id } });
  const writes = {
    async create(args) {
      assertScope();
      const row = await delegate.create(args);
      record(context, model, row.id, null, await byId(row.id));
      return row;
    },
    async createMany(args) {
      assertScope();
      const rows = await delegate.createManyAndReturn({ data: args.data, ...(args.skipDuplicates ? { skipDuplicates: true } : {}) });
      for (const row of rows) record(context, model, row.id, null, row);
      return { count: rows.length };
    },
    async update(args) {
      assertScope();
      const before = await delegate.findUnique({ where: args.where });
      const row = await delegate.update(args);
      record(context, model, row.id, before, await byId(row.id));
      return row;
    },
    async updateMany(args) {
      assertScope();
      const before = await delegate.findMany({ where: args.where });
      const result = await delegate.updateMany(args);
      const after = await delegate.findMany({ where: { id: { in: before.map((r) => r.id) } } });
      for (const b of before) record(context, model, b.id, b, after.find((a) => a.id === b.id) ?? null);
      return result;
    },
    async upsert(args) {
      assertScope();
      const before = await delegate.findUnique({ where: args.where });
      const row = await delegate.upsert(args);
      record(context, model, row.id, before, await byId(row.id));
      return row;
    },
    async delete(args) {
      assertScope();
      const before = await delegate.findUnique({ where: args.where });
      const row = await delegate.delete(args);
      if (before) record(context, model, before.id, before, null);
      return row;
    },
    async deleteMany(args) {
      assertScope();
      const before = await delegate.findMany({ where: args.where });
      const result = await delegate.deleteMany(args);
      for (const b of before) record(context, model, b.id, b, null);
      return result;
    },
  };
  return new Proxy(delegate, {
    get(target, prop) {
      if (Object.hasOwn(writes, prop)) return writes[prop];
      const value = target[prop];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
