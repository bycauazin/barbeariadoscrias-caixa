import { afterEach, describe, expect, it } from "vitest";
import { MixedHistoryScopeError, TRACKED_MODELS, changesOf, runWithHistory, scopeOf, tracked } from "../../src/shared/history.js";

/** A fake Prisma delegate: rows in a Map. */
function fakeDelegate() {
  const rows = new Map();
  let next = 0;
  return {
    rows,
    async create({ data }) {
      const row = { id: data.id ?? `r${++next}`, ...data };
      rows.set(row.id, row);
      return row;
    },
    async findUnique({ where }) {
      return rows.get(where.id) ?? null;
    },
    async update({ where, data }) {
      const row = { ...rows.get(where.id), ...data };
      rows.set(row.id, row);
      return row;
    },
  };
}

afterEach(() => TRACKED_MODELS.delete("fakeIndividual"));

describe("Histórico scopes", () => {
  it("records the scope of the rows written in a request", async () => {
    const shops = fakeDelegate();
    await runWithHistory(async (context) => {
      await tracked(shops, "shop").create({ data: { id: "s1", name: "Crias" } });
      expect(scopeOf(context)).toBe("SHOP");
      expect(changesOf(context)).toEqual([{ model: "shop", id: "s1", before: null, after: { id: "s1", name: "Crias" } }]);
    });
  });

  it("refuses to mix individual and shop rows in one action, before writing", async () => {
    TRACKED_MODELS.set("fakeIndividual", "INDIVIDUAL");
    const shops = fakeDelegate();
    const mine = fakeDelegate();
    await runWithHistory(async () => {
      await tracked(shops, "shop").create({ data: { id: "s1", name: "Crias" } });
      await expect(tracked(mine, "fakeIndividual").create({ data: { id: "a1" } })).rejects.toBeInstanceOf(MixedHistoryScopeError);
    });
    expect(mine.rows.size).toBe(0);
  });

  it("does not record outside a request, nor untracked models", async () => {
    const shops = fakeDelegate();
    expect(tracked(shops, "shop")).toBe(shops);
    await runWithHistory(async (context) => {
      const sessions = fakeDelegate();
      expect(tracked(sessions, "session")).toBe(sessions);
      expect(scopeOf(context)).toBeNull();
    });
  });
});
