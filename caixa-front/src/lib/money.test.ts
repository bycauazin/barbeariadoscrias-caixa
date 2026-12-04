import { describe, expect, it } from "vitest";
import { digitsToCents, formatBRL, formatCentsInput, HIDDEN_AMOUNT, MAX_CENTS } from "./money";
import { setValuesHidden, valuesHidden } from "./privacy";

describe("money input helpers", () => {
  it("builds cents from typed digits like a cash register", () => {
    expect(digitsToCents("1")).toBe(1);
    expect(digitsToCents("1234")).toBe(1234);
    expect(digitsToCents("R$ 1.234,56")).toBe(123_456);
    expect(digitsToCents("")).toBe(0);
    expect(digitsToCents("000150")).toBe(150);
  });

  it("caps at the maximum amount", () => {
    expect(digitsToCents("999999999999")).toBe(MAX_CENTS);
  });

  it("formats input values in pt-BR", () => {
    expect(formatCentsInput(0)).toBe("0,00");
    expect(formatCentsInput(5)).toBe("0,05");
    expect(formatCentsInput(123_456)).toBe("1.234,56");
    expect(formatCentsInput(-2_500)).toBe("25,00");
  });

  it("formats display values", () => {
    setValuesHidden(false);
    expect(formatBRL(123_456)).toBe("R$ 1.234,56");
    expect(formatBRL(-500)).toBe("-R$ 5,00");
    expect(formatBRL(1.5)).toBe("—");
  });

  it("hides amounts by default (privacy mode) unless revealed", () => {
    setValuesHidden(true);
    expect(valuesHidden()).toBe(true);
    expect(formatBRL(123_456)).toBe(HIDDEN_AMOUNT);
    expect(formatBRL(123_456, { reveal: true })).toBe("R$ 1.234,56");
    // typed values stay visible: the input must show what is being typed
    expect(formatCentsInput(123_456)).toBe("1.234,56");
  });
});
