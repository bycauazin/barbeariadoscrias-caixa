import { describe, expect, it } from "vitest";
import { parseList, parsePrice } from "../../scripts/price-list.ts";

describe("shop:services: reading a shop's own price file", () => {
  it("reads prices written the Brazilian way", () => {
    expect(parsePrice("35")).toBe(3500);
    expect(parsePrice("35,00")).toBe(3500);
    expect(parsePrice("R$ 1.234,50")).toBe(123450);
    expect(parsePrice("35.5")).toBe(3550);
    expect(parsePrice("0")).toBeNull();
    expect(parsePrice("abc")).toBeNull();
    expect(parsePrice("-10")).toBeNull();
  });

  it("skips the header and comments; the icon defaults to scissors", () => {
    const list = parseList("﻿Nome;Preço;Ícone\r\n# comentário\nCorte;35,00\n\nCorte + barba;R$ 55;sparkles\n");
    expect(list).toEqual([
      { name: "Corte", priceCents: 3500, icon: "scissors" },
      { name: "Corte + barba", priceCents: 5500, icon: "sparkles" },
    ]);
  });

  it("refuses the whole file when a line is wrong, telling which", () => {
    expect(() => parseList("Corte;abc\nBarba;20;foo\nCorte;30\nBarba;25\nbarba;25")).toThrow(/linha 1: preço “abc”[\s\S]*linha 2: ícone “foo”[\s\S]*linha 5: “barba” repetido/);
    expect(() => parseList("Nome;Preço\n")).toThrow(/nenhum serviço/);
  });
});
