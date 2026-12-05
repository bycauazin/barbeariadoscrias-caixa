import { describe, expect, it } from "vitest";
import { activeOn, netBalances, simplifyDebts, splitEqually } from "../../src/utils/splitUtils.ts";

describe("splitEqually", () => {
  it("splits in equal parts", () => {
    expect(splitEqually(10000, ["a", "b"], "a")).toEqual([
      { userId: "a", shareCents: 5000 },
      { userId: "b", shareCents: 5000 },
    ]);
  });

  it("leaves the extra cents with whoever paid", () => {
    expect(splitEqually(1001, ["a", "b"], "b")).toEqual([
      { userId: "a", shareCents: 500 },
      { userId: "b", shareCents: 501 },
    ]);
    const three = splitEqually(1000, ["a", "b", "c"], "c");
    expect(three.map((s) => s.shareCents)).toEqual([333, 333, 334]);
    expect(three.reduce((sum, s) => sum + s.shareCents, 0)).toBe(1000);
  });

  it("works with one partner alone (pays it all)", () => {
    expect(splitEqually(3200, ["a"], "a")).toEqual([{ userId: "a", shareCents: 3200 }]);
  });

  it("ignores a repeated partner and refuses bad input", () => {
    expect(splitEqually(100, ["a", "a", "b"], "a")).toHaveLength(2);
    expect(() => splitEqually(0, ["a"], "a")).toThrow();
    expect(() => splitEqually(10.5, ["a"], "a")).toThrow();
    expect(() => splitEqually(100, [], "a")).toThrow();
    expect(() => splitEqually(100, ["a", "b"], "c")).toThrow();
  });
});

describe("netBalances and simplifyDebts", () => {
  const expense = (paidById: string, amountCents: number, members: string[]) => ({ paidById, amountCents, shares: splitEqually(amountCents, members, paidById) });

  it("two partners: whoever paid more is owed half the difference", () => {
    const net = netBalances([expense("a", 3200, ["a", "b"]), expense("b", 100000, ["a", "b"])], []);
    expect(Object.fromEntries(net)).toEqual({ a: -48400, b: 48400 });
    expect(simplifyDebts(net)).toEqual([{ from: "a", to: "b", amountCents: 48400 }]);
  });

  it("a settlement cuts the balance; settled in full means no debts", () => {
    const expenses = [expense("a", 17000, ["a", "b"])];
    expect(simplifyDebts(netBalances(expenses, [{ fromUserId: "b", toUserId: "a", amountCents: 5000 }]))).toEqual([{ from: "b", to: "a", amountCents: 3500 }]);
    const settled = netBalances(expenses, [{ fromUserId: "b", toUserId: "a", amountCents: 8500 }]);
    expect([...settled.values()]).toEqual([0, 0]);
    expect(simplifyDebts(settled)).toEqual([]);
  });

  it("lists partners with nothing yet when asked", () => {
    expect(Object.fromEntries(netBalances([], [], ["a", "b"]))).toEqual({ a: 0, b: 0 });
  });

  it("three partners: as few payments as possible", () => {
    // a paid 300 for all, b paid 90 for all (parts of 100 and 30 each), c paid nothing.
    const net = netBalances([expense("a", 30000, ["a", "b", "c"]), expense("b", 9000, ["a", "b", "c"])], []);
    expect(Object.fromEntries(net)).toEqual({ a: 17000, b: -4000, c: -13000 });
    expect(simplifyDebts(net)).toEqual([
      { from: "c", to: "a", amountCents: 13000 },
      { from: "b", to: "a", amountCents: 4000 },
    ]);
  });

  it("a deleted account (null user) counts only for who is still there", () => {
    const net = netBalances([{ paidById: "a", amountCents: 100, shares: [{ userId: "a", shareCents: 50 }, { userId: null, shareCents: 50 }] }], [{ fromUserId: null, toUserId: "a", amountCents: 50 }]);
    expect(Object.fromEntries(net)).toEqual({ a: 0 });
  });

  it("refuses balances that do not add up to zero", () => {
    expect(() => simplifyDebts(new Map([["a", 10]]))).toThrow();
  });
});

describe("activeOn", () => {
  it("counts a partner from the day they joined until the day before they left", () => {
    expect(activeOn("2026-12-01", "2026-12-01", null)).toBe(true);
    expect(activeOn("2026-11-30", "2026-12-01", null)).toBe(false);
    expect(activeOn("2026-12-09", "2026-12-01", "2026-12-10")).toBe(true);
    expect(activeOn("2026-12-10", "2026-12-01", "2026-12-10")).toBe(false);
  });
});
