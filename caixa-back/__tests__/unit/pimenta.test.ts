import { describe, expect, it } from "vitest";
import { dayClosing, isCourtesy, paidCents, paymentParts, paymentText, splitError } from "../../src/utils/appointmentUtils.ts";
import { openTabs, tabBalances } from "../../src/utils/tabUtils.ts";

const METHODS = ["PIX", "CASH", "DEBIT", "CREDIT"] as const;

describe("pagamento com fiado", () => {
  it("o que foi pago na hora é o total menos o fiado", () => {
    expect(paidCents({ paymentMethod: "PIX", totalCents: 5000, owedCents: 2000 })).toBe(3000);
    expect(paymentParts({ paymentMethod: "PIX", totalCents: 5000, owedCents: 2000 })).toEqual([{ method: "PIX", cents: 3000 }]);
    expect(paymentParts({ paymentMethod: "PIX", splitMethod: "CASH", splitCents: 1000, totalCents: 5000, owedCents: 2000 })).toEqual([
      { method: "PIX", cents: 2000 },
      { method: "CASH", cents: 1000 },
    ]);
    expect(paymentParts({ paymentMethod: null, totalCents: 5000, owedCents: 5000 })).toEqual([]);
  });

  it("fiado inteiro não é cortesia", () => {
    expect(isCourtesy({ totalCents: 0 })).toBe(true);
    expect(isCourtesy({ totalCents: 5000 })).toBe(false);
  });

  it("descreve o pagamento por escrito", () => {
    expect(paymentText({ paymentMethod: "PIX", totalCents: 5000 })).toBe("Pix");
    expect(paymentText({ paymentMethod: null, totalCents: 0 })).toBe("Cortesia");
    expect(paymentText({ paymentMethod: null, totalCents: 5000, owedCents: 5000 })).toBe("Fiado");
    expect(paymentText({ paymentMethod: "PIX", totalCents: 5000, owedCents: 2000 })).toBe("Pix R$ 30,00 + fiado R$ 20,00");
  });

  it("a segunda parte de uma divisão é menor que o valor pago na hora", () => {
    expect(splitError(3000, "PIX", { method: "CASH", amountCents: 3000 }, true)).toBe("A segunda parte precisa ser menor que o valor pago.");
    expect(splitError(3000, "PIX", { method: "CASH", amountCents: 2999 })).toBeNull();
  });
});

describe("fechamento do dia com fiado", () => {
  it("o fiado não entra no caixa; o recebido do livro entra, na forma em que foi pago", () => {
    const closing = dayClosing(
      [
        { paymentMethod: "PIX", totalCents: 5000, owedCents: 2000 },
        { paymentMethod: null, totalCents: 4000, owedCents: 4000 },
        { paymentMethod: null, totalCents: 0 },
      ],
      METHODS,
      [{ method: "CASH", amountCents: 1500 }],
    );
    expect(closing).toMatchObject({ totalCents: 4500, servicesCents: 9000, owedCents: 6000, receivedCents: 1500, count: 3, courtesyCount: 1, fiadoCount: 2, receivedCount: 1 });
    expect(Object.fromEntries(closing.byPayment.map((p) => [p.method, p.totalCents]))).toEqual({ PIX: 3000, CASH: 1500, DEBIT: 0, CREDIT: 0 });
  });
});

describe("saldo do Livro da Pimenta", () => {
  it("soma fiados e anotações, desconta o recebido; a lista traz só quem deve, quem deve mais primeiro", () => {
    const balances = tabBalances(
      [
        { clientId: "ze", cents: 3000, date: "2026-12-03" },
        { clientId: "caio", cents: 1000, date: "2026-12-05" },
      ],
      [{ clientId: "ze", cents: 2000, date: "2026-11-20" }],
      [
        { clientId: "ze", cents: 1000, date: "2026-12-06" },
        { clientId: "caio", cents: 1000, date: "2026-12-06" },
      ],
    );
    expect(balances.get("ze")).toEqual({ clientId: "ze", chargedCents: 5000, paidCents: 1000, balanceCents: 4000, since: "2026-11-20", lastPaymentDate: "2026-12-06" });
    expect(balances.get("caio")?.balanceCents).toBe(0);
    expect(openTabs(balances.values()).map((b) => b.clientId)).toEqual(["ze"]);
  });
});
