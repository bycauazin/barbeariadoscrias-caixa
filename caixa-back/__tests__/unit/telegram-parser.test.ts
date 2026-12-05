import { describe, expect, it } from "vitest";
import { distribute, guessCategory, matchBills, normalize, parseAmount, parseMessage } from "../../src/services/telegram/parser.ts";

const SERVICES = [
  { id: "corte", name: "Corte", priceCents: 3000 },
  { id: "disf", name: "Corte disfarçado", priceCents: 3500 },
  { id: "cb", name: "Corte + barba", priceCents: 5000 },
  { id: "barba", name: "Barba", priceCents: 2000 },
  { id: "sob", name: "Sobrancelha", priceCents: 1000 },
  { id: "plat", name: "Platinado", priceCents: 12000 },
];

const appt = (text: string) => {
  const parsed = parseMessage(text, SERVICES);
  if (parsed.type !== "appointment") throw new Error(`not an appointment: ${JSON.stringify(parsed)}`);
  return parsed;
};

describe("lançar atendimento por texto", () => {
  it("corte disfarçado 35 pix", () => {
    expect(appt("corte disfarçado 35 pix")).toEqual({
      type: "appointment",
      items: [{ serviceId: "disf", name: "Corte disfarçado", priceCents: 3500 }],
      amountCents: 3500,
      paymentMethod: "PIX",
      clientName: null,
      suspect: false,
    });
  });

  it("corte + barba 50 dinheiro João: the combo, the client with accents", () => {
    const p = appt("corte + barba 50 dinheiro João");
    expect(p.items.map((i) => i.serviceId)).toEqual(["cb"]);
    expect(p).toMatchObject({ amountCents: 5000, paymentMethod: "CASH", clientName: "João" });
  });

  it("platinado 120 crédito; typos and aliases", () => {
    expect(appt("platinado 120 crédito")).toMatchObject({ paymentMethod: "CREDIT", amountCents: 12000 });
    expect(appt("corte disfarsado pix").items[0]?.serviceId).toBe("disf");
    expect(appt("degradê 35 débito").items[0]?.serviceId).toBe("disf");
    expect(appt("Sobrancelhas 10 pix").items[0]?.serviceId).toBe("sob");
  });

  it("without amount, the list price; without payment, null (asked with buttons)", () => {
    expect(appt("barba")).toMatchObject({ items: [{ priceCents: 2000 }], amountCents: null, paymentMethod: null });
    expect(appt("corte cartão").paymentMethod).toBeNull();
  });

  it("two services that are not a combo, with a total", () => {
    const p = appt("barba e sobrancelha 25 pix");
    expect(p.items).toEqual([
      { serviceId: "barba", name: "Barba", priceCents: 1500 },
      { serviceId: "sob", name: "Sobrancelha", priceCents: 1000 },
    ]);
  });

  it("an unknown word before the service is suspect (the AI may read it)", () => {
    expect(appt("fiz um corte 30 pix").suspect).toBe(true);
    expect(appt("corte 30 pix Pedro Henrique").suspect).toBe(false);
  });

  it("no service: unknown", () => {
    expect(parseMessage("lavagem 30 pix", SERVICES)).toEqual({ type: "unknown", reason: "no_service" });
    expect(parseMessage("bom dia meu chapa", SERVICES)).toEqual({ type: "unknown", reason: "unclear" });
    expect(parseMessage("   ", SERVICES)).toEqual({ type: "unknown", reason: "empty" });
  });
});

describe("consultas e comandos", () => {
  const q = (text: string) => parseMessage(text, SERVICES);
  it("quick questions about the barber's own numbers", () => {
    expect(q("quanto fiz hoje?")).toEqual({ type: "query", query: "today" });
    expect(q("e na semana")).toEqual({ type: "query", query: "week" });
    expect(q("quanto faturei no mês")).toEqual({ type: "query", query: "month" });
    expect(q("fechamento")).toEqual({ type: "query", query: "closing" });
    expect(q("últimos atendimentos")).toEqual({ type: "query", query: "latest" });
    expect(q("quanto eu devo")).toEqual({ type: "query", query: "owe" });
    expect(q("me manda o relatório")).toEqual({ type: "query", query: "reports" });
    expect(q("/ajuda")).toEqual({ type: "query", query: "help" });
  });

  it("commands", () => {
    expect(q("/novo")).toEqual({ type: "command", command: "novo" });
    expect(q("/novo@crias_bot")).toEqual({ type: "command", command: "novo" });
    expect(q("desfazer")).toEqual({ type: "command", command: "undo" });
    expect(q("/desconectar")).toEqual({ type: "command", command: "desconectar" });
  });
});

describe("contas da barbearia", () => {
  it("paguei lâminas 32", () => {
    expect(parseMessage("paguei lâminas 32", SERVICES)).toEqual({ type: "expense", description: "Lâminas", category: "BLADES", amountCents: 3200, text: "paguei lâminas 32" });
  });

  it("paguei aluguel: no amount (the fixed bill of the month)", () => {
    expect(parseMessage("paguei o aluguel", SERVICES)).toMatchObject({ type: "expense", description: "Aluguel", category: "RENT", amountCents: null });
  });

  it("comprei pomada 45,90", () => {
    expect(parseMessage("comprei pomada 45,90", SERVICES)).toMatchObject({ description: "Pomada", category: "PRODUCTS", amountCents: 4590 });
  });

  it("guesses the category and matches fixed bills", () => {
    expect(guessCategory("conta de luz")).toBe("ELECTRICITY");
    expect(guessCategory("café")).toBe("OTHER");
    const bills = [{ name: "Aluguel" }, { name: "Internet" }, { name: "Conta de luz" }];
    expect(matchBills("paguei o aluguel", bills)).toEqual([{ name: "Aluguel" }]);
    expect(matchBills("paguei a luz", bills)).toEqual([{ name: "Conta de luz" }]);
    expect(matchBills("paguei lâminas", bills)).toEqual([]);
  });
});

describe("helpers", () => {
  it("normalizes and reads typed amounts", () => {
    expect(normalize("  Corte+Barba  JOÃO ")).toBe("corte + barba joao");
    expect(parseAmount("40")).toBe(4000);
    expect(parseAmount("R$ 37,50")).toBe(3750);
    expect(parseAmount("quarenta")).toBeNull();
  });

  it("distributes a typed total over several services", () => {
    const items = [SERVICES[3]!, SERVICES[4]!];
    expect(distribute(items, 2500).map((i) => i.priceCents)).toEqual([1500, 1000]);
    expect(distribute(items, 900).map((i) => i.priceCents)).toEqual([450, 450]);
    expect(distribute(items, null).map((i) => i.priceCents)).toEqual([2000, 1000]);
  });
});
