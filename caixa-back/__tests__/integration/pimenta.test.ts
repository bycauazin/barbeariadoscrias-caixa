import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.ts";
import { localDateTime } from "../../src/utils/appointmentUtils.ts";
import { addDays } from "../../src/utils/dateUtils.ts";
import { ORIGIN, createLoggedInUser, createShop, resetDatabase, type TestUser } from "./helpers.ts";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const today = () => localDateTime("America/Sao_Paulo").date;

/**
 * Livro da Pimenta (fiado): an appointment paid in part or not at all, debts
 * written straight in the book, "Recebi" entering the closing of the day it
 * was paid, and the balance never going below zero.
 */
async function setup() {
  const a = await createLoggedInUser({ name: "Ana" });
  const b = await createLoggedInUser({ name: "Bruno" });
  await createShop({ name: "Barbearia Teste" }, [a, b]);
  const send = (member: TestUser, method: "get" | "post" | "put" | "patch" | "delete", path: string, body?: object) =>
    member.agent[method](`/api/v1${path}`).set("Origin", ORIGIN).send(body);
  const corte = (await send(a, "post", "/services", { name: "Corte", priceCents: 5000 })).body.data;
  const launch = (body: object) => send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], ...body });
  const book = async () => (await a.agent.get("/api/v1/pimenta")).body.data;
  const closing = async (date?: string) => (await a.agent.get(`/api/v1/appointments${date ? `?date=${date}` : ""}`)).body.data;
  return { a, b, send, corte, launch, book, closing };
}

describe("atendimento pago em parte ou fiado", () => {
  it("pagou metade: só a metade entra no caixa do dia, a outra fica na pimenta", async () => {
    const { launch, book, closing } = await setup();
    const res = await launch({ paymentMethod: "PIX", owedCents: 2500, clientName: "Zé" });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ totalCents: 5000, owedCents: 2500, paidCents: 2500, courtesy: false, payments: [{ method: "PIX", amountCents: 2500 }] });

    const day = await closing();
    expect(day.closing).toMatchObject({ totalCents: 2500, servicesCents: 5000, owedCents: 2500, receivedCents: 0, fiadoCount: 1, courtesyCount: 0 });
    expect(day.closing.byPayment.find((p: { method: string }) => p.method === "PIX").totalCents).toBe(2500);

    const pimenta = await book();
    expect(pimenta.totalCents).toBe(2500);
    expect(pimenta.clients).toMatchObject([{ name: "Zé", balanceCents: 2500, since: today() }]);
  });

  it("não pagou nada: sem forma de pagamento, não é cortesia, e precisa do nome do cliente", async () => {
    const { launch, book } = await setup();
    const nameless = await launch({ owedCents: 5000 });
    expect(nameless.status).toBe(422);
    expect(nameless.body.fields.clientName).toBe("Quem ficou devendo? Escreva o nome do cliente.");

    const res = await launch({ owedCents: 5000, clientName: "Zé" });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ paymentMethod: null, courtesy: false, paidCents: 0, payments: [] });
    expect((await book()).totalCents).toBe(5000);
  });

  it("recusa fiado maior que o total, fiado em cortesia e divisão maior que o que foi pago", async () => {
    const { launch } = await setup();
    expect((await launch({ paymentMethod: "PIX", owedCents: 6000, clientName: "Zé" })).body.fields.owedCents).toBe("O fiado não pode passar do total.");
    expect((await launch({ courtesy: true, owedCents: 1000, clientName: "Zé" })).status).toBe(422);
    const split = await launch({ paymentMethod: "PIX", owedCents: 2500, clientName: "Zé", split: { method: "CASH", amountCents: 2500 } });
    expect(split.body.fields.split).toBe("A segunda parte precisa ser menor que o valor pago.");
    const ok = await launch({ paymentMethod: "PIX", owedCents: 2000, clientName: "Zé", split: { method: "CASH", amountCents: 1000 } });
    expect(ok.body.data.payments).toEqual([
      { method: "PIX", amountCents: 2000 },
      { method: "CASH", amountCents: 1000 },
    ]);
  });

  it("editar sem mandar o fiado mantém o que estava", async () => {
    const { send, a, launch, corte } = await setup();
    const made = (await launch({ paymentMethod: "PIX", owedCents: 2500, clientName: "Zé" })).body.data;
    const edited = await send(a, "put", `/appointments/${made.id}`, { items: [{ serviceId: corte.id }], paymentMethod: "CASH" });
    expect(edited.body.data).toMatchObject({ owedCents: 2500, paymentMethod: "CASH" });
  });
});

describe("Livro da Pimenta", () => {
  it("o dinheiro recebido entra no fechamento do dia em que o cliente pagou, não no dia do corte", async () => {
    const { a, send, launch, book, closing } = await setup();
    const yesterday = addDays(today(), -1);
    const made = (await launch({ owedCents: 5000, clientName: "Zé", date: yesterday, time: "10:00" })).body.data;
    const clientId = (await book()).clients[0].id;

    const paid = await send(a, "post", "/pimenta/payments", { clientId, amountCents: 2000, method: "CASH" });
    expect(paid.status).toBe(201);
    expect(paid.body.data).toMatchObject({ balanceCents: 3000, chargedCents: 5000, paidCents: 2000 });
    expect(paid.body.data.moves.map((m: { kind: string }) => m.kind)).toEqual(["payment", "appointment"]);
    expect(paid.body.data.moves[1]).toMatchObject({ id: made.id, amountCents: 5000, description: "Corte" });

    const day = await closing();
    expect(day.closing).toMatchObject({ totalCents: 2000, servicesCents: 0, receivedCents: 2000, receivedCount: 1, count: 0 });
    expect(day.received).toMatchObject([{ amountCents: 2000, method: "CASH", client: { name: "Zé" } }]);
    expect((await closing(yesterday)).closing).toMatchObject({ totalCents: 0, servicesCents: 5000, owedCents: 5000 });
  });

  it("não recebe mais do que o cliente deve", async () => {
    const { a, send } = await setup();
    const clientId = (await send(a, "post", "/pimenta/entries", { clientName: "Zé", amountCents: 3000 })).body.data.client.id;
    const res = await send(a, "post", "/pimenta/payments", { clientId, amountCents: 3001, method: "PIX" });
    expect(res.status).toBe(422);
    expect(res.body.fields.amountCents).toBe("Ele deve R$ 30,00. Lance no máximo isso.");
    expect((await send(a, "post", "/pimenta/payments", { clientId, amountCents: 3000, method: "PIX" })).body.data.balanceCents).toBe(0);
    expect((await send(a, "post", "/pimenta/payments", { clientId, amountCents: 1, method: "PIX" })).body.fields.amountCents).toBe("Esse cliente não deve nada.");
    // Quitado: sai da lista de quem deve.
    expect((await a.agent.get("/api/v1/pimenta")).body.data).toMatchObject({ totalCents: 0, clients: [] });
  });

  it("anotar fiado direto soma ao fiado dos atendimentos do mesmo cliente", async () => {
    const { a, send, launch, book } = await setup();
    await launch({ paymentMethod: "PIX", owedCents: 1000, clientName: "Zé" });
    const res = await send(a, "post", "/pimenta/entries", { clientName: "zé", amountCents: 2500, note: "Pomada" });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ client: { name: "Zé" }, balanceCents: 3500 });
    expect((await book()).clients).toHaveLength(1);
    expect(await prisma.client.count()).toBe(1);
  });

  it("apagar o fiado de um cliente que já pagou é recusado; apagando o pagamento antes, vai", async () => {
    const { a, send, launch, book } = await setup();
    const made = (await launch({ owedCents: 5000, clientName: "Zé" })).body.data;
    const clientId = (await book()).clients[0].id;
    const paid = (await send(a, "post", "/pimenta/payments", { clientId, amountCents: 2000, method: "PIX" })).body.data;

    const refused = await send(a, "delete", `/appointments/${made.id}`);
    expect(refused.status).toBe(409);
    expect(refused.body.message).toContain("já pagou R$ 20,00");
    expect(await prisma.appointment.count()).toBe(1);

    const paymentId = paid.moves.find((m: { kind: string }) => m.kind === "payment").id;
    expect((await send(a, "delete", `/pimenta/payments/${paymentId}`)).status).toBe(200);
    expect((await send(a, "delete", `/appointments/${made.id}`)).status).toBe(204);
  });

  it("Recebi vai para o Histórico e Desfazer devolve a dívida", async () => {
    const { a, send } = await setup();
    const clientId = (await send(a, "post", "/pimenta/entries", { clientName: "Zé", amountCents: 3000 })).body.data.client.id;
    const paid = await send(a, "post", "/pimenta/payments", { clientId, amountCents: 1000, method: "DEBIT" });
    const actionId = String(paid.headers["x-history-action"]);
    const history = (await a.agent.get("/api/v1/history")).body.data;
    expect(history[0].summary).toBe("Recebeu do Livro da Pimenta: R$ 10,00 (Débito)");
    expect(history[1].summary).toBe("Anotou fiado no Livro da Pimenta: R$ 30,00");

    expect((await send(a, "post", `/history/${actionId}/undo`)).status).toBe(200);
    expect((await a.agent.get(`/api/v1/pimenta/clients/${clientId}`)).body.data.balanceCents).toBe(3000);
  });

  it("juntar clientes leva o livro junto", async () => {
    const { a, send } = await setup();
    const ze = (await send(a, "post", "/pimenta/entries", { clientName: "Zé", amountCents: 1000 })).body.data.client.id;
    const jose = (await send(a, "post", "/pimenta/entries", { clientName: "José", amountCents: 2000 })).body.data.client.id;
    await send(a, "post", "/pimenta/payments", { clientId: ze, amountCents: 500, method: "PIX" });
    expect((await send(a, "post", `/clients/${ze}/merge`, { intoId: jose })).status).toBe(200);
    expect((await a.agent.get(`/api/v1/pimenta/clients/${jose}`)).body.data).toMatchObject({ balanceCents: 2500, chargedCents: 3000, paidCents: 500 });
  });

  it("relatório: o recebido entra nas formas de pagamento e o fiado aparece à parte", async () => {
    const { a, send, launch, book } = await setup();
    await launch({ paymentMethod: "PIX", owedCents: 2000, clientName: "Zé" });
    const clientId = (await book()).clients[0].id;
    await send(a, "post", "/pimenta/payments", { clientId, amountCents: 500, method: "CASH" });
    const report = (await a.agent.get("/api/v1/reports?preset=today")).body.data;
    expect(report.totals.revenueCents).toBe(5000);
    expect(report.fiado).toEqual({ owedCents: 2000, fiadoCount: 1, receivedCents: 500 });
    const money = Object.fromEntries(report.byPayment.map((p: { method: string; revenueCents: number }) => [p.method, p.revenueCents]));
    expect(money).toMatchObject({ PIX: 3000, CASH: 500 });
  });
});
