import { describe, expect, it } from "vitest";
import { appointmentTotal, byMostUsed, dayClosing, isClockTime, localDateTime, paymentParts, paymentText, splitError } from "../../src/utils/appointmentUtils.ts";
import { CRIAS_PRICE_LIST, SERVICE_ICONS, SUGGESTED_SERVICES } from "../../src/shared/servicePresets.ts";
import { PAYMENT_METHODS, SERVICE_NAME_MAX } from "../../src/shared/constants.ts";

describe("appointment rules", () => {
  it("accepts only HH:MM from 00:00 to 23:59", () => {
    for (const ok of ["00:00", "09:05", "23:59", "12:30"]) expect(isClockTime(ok)).toBe(true);
    for (const bad of ["24:00", "9:05", "12:60", "12:3", "", null, "12:30:00"]) expect(isClockTime(bad)).toBe(false);
  });

  it("splits a payment in two parts, and a cortesia has none", () => {
    expect(paymentParts({ paymentMethod: "PIX", totalCents: 3500 })).toEqual([{ method: "PIX", cents: 3500 }]);
    expect(paymentParts({ paymentMethod: "PIX", splitMethod: "CASH", splitCents: 1500, totalCents: 3500 })).toEqual([
      { method: "PIX", cents: 2000 },
      { method: "CASH", cents: 1500 },
    ]);
    expect(paymentParts({ paymentMethod: null, totalCents: 0 })).toEqual([]);
    expect(paymentText({ paymentMethod: "PIX", splitMethod: "CASH", splitCents: 1500, totalCents: 3500 })).toBe("Pix R$ 20,00 + Dinheiro R$ 15,00");
    expect(paymentText({ paymentMethod: null, totalCents: 0 })).toBe("Cortesia");
    expect(splitError(3500, "PIX", { method: "PIX", amountCents: 100 })).toBe("Escolha outra forma para a segunda parte.");
    expect(splitError(3500, "PIX", { method: "CASH", amountCents: 3500 })).toBe("A segunda parte precisa ser menor que o total.");
    expect(splitError(3500, "PIX", { method: "CASH", amountCents: 3499 })).toBeNull();
    const closing = dayClosing(
      [
        { paymentMethod: "PIX", splitMethod: "CASH", splitCents: 1500, totalCents: 3500 },
        { paymentMethod: null, totalCents: 0 },
      ],
      PAYMENT_METHODS,
    );
    expect(closing).toMatchObject({ totalCents: 3500, count: 2, courtesyCount: 1 });
    expect(closing.byPayment.slice(0, 2)).toEqual([
      { method: "PIX", totalCents: 2000, count: 1 },
      { method: "CASH", totalCents: 1500, count: 1 },
    ]);
  });

  it("reads date and time in the shop's time zone, not UTC", () => {
    // 02:30 UTC on Dec 5 is still 23:30 on Dec 4 in São Paulo (UTC−3).
    expect(localDateTime("America/Sao_Paulo", new Date("2026-12-05T02:30:00Z"))).toEqual({ date: "2026-12-04", time: "23:30" });
    expect(localDateTime("America/Sao_Paulo", new Date("2026-12-05T03:00:00Z"))).toEqual({ date: "2026-12-05", time: "00:00" });
  });

  it("totals the prices charged, in cents", () => {
    expect(appointmentTotal([{ priceCents: 5000 }, { priceCents: 1500 }])).toBe(6500);
    expect(() => appointmentTotal([])).toThrow();
    expect(() => appointmentTotal([{ priceCents: 10.5 }])).toThrow();
  });

  it("closes the day by payment method, listing every method", () => {
    const closing = dayClosing(
      [
        { paymentMethod: "PIX", totalCents: 5000 },
        { paymentMethod: "CASH", totalCents: 3000 },
        { paymentMethod: "PIX", totalCents: 8000 },
      ],
      PAYMENT_METHODS,
    );
    expect(closing.totalCents).toBe(16000);
    expect(closing.count).toBe(3);
    expect(closing.byPayment).toEqual([
      { method: "PIX", totalCents: 13000, count: 2 },
      { method: "CASH", totalCents: 3000, count: 1 },
      { method: "DEBIT", totalCents: 0, count: 0 },
      { method: "CREDIT", totalCents: 0, count: 0 },
    ]);
    expect(dayClosing([], PAYMENT_METHODS).totalCents).toBe(0);
    expect(() => dayClosing([{ paymentMethod: "CHEQUE", totalCents: 1 }], PAYMENT_METHODS)).toThrow();
  });

  it("orders services by the barber's own uses, then by the shop's order", () => {
    const services = [
      { id: "a", position: 0 },
      { id: "b", position: 1 },
      { id: "c", position: 2 },
      { id: "d", position: 3 },
    ];
    expect(byMostUsed(services, new Map([["c", 5], ["b", 2]])).map((s) => s.id)).toEqual(["c", "b", "a", "d"]);
  });
});

describe("service presets", () => {
  it("has the Barbearia dos Crias table from 2026-12-01, exactly as on the board", () => {
    expect(CRIAS_PRICE_LIST.map((s) => [s.name, s.priceCents])).toEqual([
      ["Corte simples (um pente em tudo)", 3000],
      ["Disfarçado na máquina", 5000],
      ["Disfarçado + navalhado", 5000],
      ["Disfarçado na máquina + tesoura", 5000],
      ["Disfarçado + navalhado + tesoura", 5000],
      ["Barba simples (raspar tudo)", 1500],
      ["Barba modelada / cavanhaque", 3000],
      ["Barba pigmentada", 3500],
      ["Pigmentação", 2000],
      ["Pigmentação no pé", 1000],
      ["Pé de cabelo", 2000],
      ["Reflexo alinhado", 8000],
      ["Brancão platinado", 8000],
      ["Vermelhão", 8000],
    ]);
  });

  it("every preset fits the rules (unique name, length, positive price, known icon)", () => {
    for (const list of [CRIAS_PRICE_LIST, SUGGESTED_SERVICES]) {
      const names = list.map((s) => s.name.toLowerCase());
      expect(new Set(names).size).toBe(names.length);
      for (const s of list) {
        expect(s.name.length).toBeLessThanOrEqual(SERVICE_NAME_MAX);
        expect(Number.isSafeInteger(s.priceCents) && s.priceCents > 0).toBe(true);
        expect(SERVICE_ICONS).toContain(s.icon);
      }
    }
  });
});
