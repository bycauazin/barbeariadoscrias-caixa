import { describe, expect, it } from "vitest";
import { formatBRL, parseBRLToCents, splitInstallments, sumCents, MAX_CENTS } from "../../src/utils/moneyUtils.ts";

describe("splitInstallments", () => {
  it("splits R$ 1.000 into 10 installments of R$ 100", () => {
    const parts = splitInstallments(100_000, 10);
    expect(parts).toHaveLength(10);
    expect(parts.every((p) => p === 10_000)).toBe(true);
  });

  it("preserves the exact total when cents do not divide evenly (R$ 100 / 3)", () => {
    const parts = splitInstallments(10_000, 3);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(sumCents(parts)).toBe(10_000);
  });

  it("puts all leftover cents on the first installment, like the card issuers", () => {
    // Real Mercado Pago invoices: R$ 724,64 in 12× and R$ 88,99 in 5×.
    expect(splitInstallments(72_464, 12)).toEqual([6046, ...Array(11).fill(6038)]);
    expect(splitInstallments(8899, 5)).toEqual([1783, 1779, 1779, 1779, 1779]);
  });

  it("preserves totals for many awkward combinations", () => {
    for (const total of [1, 7, 99, 101, 12_345, 99_999, 1_000_001]) {
      for (let n = 1; n <= 24; n++) {
        const parts = splitInstallments(total, n);
        expect(sumCents(parts)).toBe(total);
        expect(new Set(parts.slice(1)).size).toBeLessThanOrEqual(1);
        expect(parts[0]).toBeGreaterThanOrEqual(parts[n - 1] ?? Infinity);
      }
    }
  });

  it("handles negative totals (refunds) symmetrically", () => {
    expect(splitInstallments(-10_000, 3)).toEqual([-3334, -3333, -3333]);
  });

  it("rejects invalid counts and non-integer cents", () => {
    expect(() => splitInstallments(1000, 0)).toThrow(RangeError);
    expect(() => splitInstallments(10.5, 2)).toThrow(TypeError);
  });
});

describe("parseBRLToCents", () => {
  it.each([
    ["1.234,56", 123_456],
    ["1234,56", 123_456],
    ["1234,5", 123_450],
    ["R$ 10", 1_000],
    ["R$ 1.000.000,00", 100_000_000],
    ["0,01", 1],
    [",5", 50],
    ["-3,00", -300],
    ["1234.56", 123_456],
    ["1.000", 100_000],
  ])("parses %s", (input, expected) => {
    expect(parseBRLToCents(input)).toBe(expected);
  });

  it.each(["", "abc", "1,2,3", "1,234", "12.34.5", "1.23,4"])("rejects %s", (input) => {
    expect(parseBRLToCents(input)).toBeNull();
  });

  it("rejects amounts above the maximum", () => {
    expect(parseBRLToCents(String(MAX_CENTS / 100 + 1))).toBeNull();
  });

  it("does not suffer float rounding (0,29 → 29 cents)", () => {
    expect(parseBRLToCents("0,29")).toBe(29);
    expect(parseBRLToCents("1.005,10")).toBe(100_510);
  });
});

describe("formatBRL", () => {
  it("formats cents in pt-BR", () => {
    expect(formatBRL(123_456)).toBe("R$ 1.234,56");
    expect(formatBRL(-500)).toBe("-R$ 5,00");
    expect(formatBRL(1500, { signed: true })).toBe("+R$ 15,00");
  });

  it("refuses floats", () => {
    expect(() => formatBRL(1.5)).toThrow(TypeError);
  });
});
