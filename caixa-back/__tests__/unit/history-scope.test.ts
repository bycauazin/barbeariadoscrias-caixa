import { afterEach, describe, expect, it } from "vitest";
import type { HistoryScope } from "@prisma/client";
import { MixedHistoryScopeError, TRACKED_MODELS, changesOf, runWithHistory, scopeOf, tracked } from "../../src/shared/history.ts";

type FakeRow = Record<string, unknown> & { id: string };

/** The list of tracked models, opened up so a test can add a fake one. */
const trackedModels = TRACKED_MODELS as unknown as Map<string, HistoryScope>;

/** A fake Prisma delegate: rows in a Map. */
function fakeDelegate() {
  const rows = new Map<string, FakeRow>();
  let next = 0;
  return {
    rows,
    async create({ data }: { data: Partial<FakeRow> }) {
      const row = { id: data.id ?? `r${++next}`, ...data } as FakeRow;
      rows.set(row.id, row);
      return row;
    },
    async findUnique({ where }: { where: { id: string } }) {
      return rows.get(where.id) ?? null;
    },
    async update({ where, data }: { where: { id: string }; data: Partial<FakeRow> }) {
      const row = { ...rows.get(where.id), ...data } as FakeRow;
      rows.set(row.id, row);
      return row;
    },
  };
}

afterEach(() => trackedModels.delete("fakeIndividual"));

describe("HistÃ³rico scopes", () => {
  it("records the scope of the rows written in a request", async () => {
    const shops = fakeDelegate();
    await runWithHistory(async (context) => {
      await tracked(shops, "shop").create({ data: { id: "s1", name: "Crias" } });
      expect(scopeOf(context)).toBe("SHOP");
      expect(changesOf(context)).toEqual([{ model: "shop", id: "s1", before: null, after: { id: "s1", name: "Crias" } }]);
    });
  });

  it("refuses to mix individual and shop rows in one action, before writing", async () => {
    trackedModels.set("fakeIndividual", "INDIVIDUAL");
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
