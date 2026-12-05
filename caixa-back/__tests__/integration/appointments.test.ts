import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.ts";
import ServiceService from "../../src/services/ServiceService.ts";
import { CRIAS_PRICE_LIST } from "../../src/shared/servicePresets.ts";
import { localDateTime } from "../../src/utils/appointmentUtils.ts";
import { addDays } from "../../src/utils/dateUtils.ts";
import { ORIGIN, createLoggedInUser, createShop, resetDatabase, type TestUser } from "./helpers.ts";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const today = () => localDateTime("America/Sao_Paulo").date;

async function setup() {
  const a = await createLoggedInUser({ name: "Ana" });
  const b = await createLoggedInUser({ name: "Bruno" });
  const shop = await createShop({ name: "Barbearia Teste" }, [a, b]);
  const send = (member: TestUser, method: "get" | "post" | "put" | "patch" | "delete", path: string, body?: object) =>
    member.agent[method](`/api/v1${path}`).set("Origin", ORIGIN).send(body);
  const service = async (name: string, priceCents: number) => (await send(a, "post", "/services", { name, priceCents })).body.data;
  return { a, b, shop, send, service };
}

describe("serviços (shop list)", () => {
  it("adds, edits and orders the list; names are unique whatever the case", async () => {
    const { a, b, send, service } = await setup();
    const corte = await service("Corte", 3000);
    const barba = await service("Barba", 1500);
    expect((await send(b, "post", "/services", { name: "  corte ", priceCents: 1 })).body.fields.name).toBe("Já existe um serviço com esse nome.");
    expect((await send(b, "patch", `/services/${corte.id}`, { priceCents: 3500 })).body.data.priceCents).toBe(3500);
    const ordered = (await send(a, "put", "/services/order", { ids: [barba.id, corte.id] })).body.data;
    expect(ordered.map((s: { name: string }) => s.name)).toEqual(["Barba", "Corte"]);
    expect((await send(a, "post", "/services", { name: "Platinado", priceCents: 0 })).status).toBe(422);
  });

  it("the price change shows in the shop's history for every partner, with who made it", async () => {
    const { a, b, send, service } = await setup();
    const platinado = await service("Platinado", 12000);
    await send(a, "patch", `/services/${platinado.id}`, { priceCents: 14000 });
    const history = (await b.agent.get("/api/v1/history?scope=shop")).body.data;
    expect(history[0]).toMatchObject({ summary: "Mudou o preço do “Platinado” de R$ 120,00 para R$ 140,00", author: { name: "Ana", isMe: false }, canUndo: false });
    expect(history[1].summary).toBe("Cadastrou o serviço “Platinado” (R$ 120,00)");
  });

  it("deletes a service never used; a used one is deactivated and past appointments keep their price", async () => {
    const { a, send, service } = await setup();
    const unused = await service("Sobrancelha", 1000);
    expect((await send(a, "delete", `/services/${unused.id}`)).body.data).toEqual({ deleted: true, deactivated: false });

    const corte = await service("Corte", 3000);
    const appointment = (await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "PIX" })).body.data;
    await send(a, "patch", `/services/${corte.id}`, { priceCents: 4000, name: "Corte novo" });
    expect((await send(a, "delete", `/services/${corte.id}`)).body.data).toEqual({ deleted: false, deactivated: true });
    const after = (await a.agent.get(`/api/v1/appointments/${appointment.id}`)).body.data;
    expect(after.items[0]).toMatchObject({ name: "Corte", priceCents: 3000 });
    expect(after.totalCents).toBe(3000);
  });

  it("loads the suggested list only into an empty list", async () => {
    const { a, send } = await setup();
    const list = (await send(a, "post", "/services/suggested")).body.data;
    expect(list.length).toBeGreaterThan(5);
    expect((await send(a, "post", "/services/suggested")).status).toBe(409);
    const history = (await a.agent.get("/api/v1/history?scope=shop")).body.data;
    expect(history[0].summary).toBe(`Cadastrou ${list.length} serviços`);
  });

  it("applies the Barbearia dos Crias price table (script), and again without duplicating", async () => {
    const { a, shop, service } = await setup();
    await service("vermelhão", 9000); // same name, other case and price
    const scope = { shopId: shop.id, userId: a.user.id };
    const first = await ServiceService.applyPriceList(scope, CRIAS_PRICE_LIST);
    expect(first.created).toHaveLength(13);
    expect(first.updated).toEqual(["Vermelhão"]);
    const again = await ServiceService.applyPriceList(scope, CRIAS_PRICE_LIST);
    expect(again).toEqual({ created: [], updated: [], unchanged: CRIAS_PRICE_LIST.map((s) => s.name) });
    const list = await ServiceService.list(scope);
    expect(list).toHaveLength(14);
    expect(list.find((s) => s.name === "Corte simples (um pente em tudo)")?.priceCents).toBe(3000);
  });
});

describe("atendimentos (individual)", () => {
  it("launches with the list price, totals the day and closes it by payment method", async () => {
    const { a, send, service } = await setup();
    const corte = await service("Disfarçado na máquina", 5000);
    const barba = await service("Barba simples", 1500);
    const first = await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }, { serviceId: barba.id }], paymentMethod: "PIX", clientName: "João", time: "10:00" });
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ date: today(), totalCents: 6500, paymentMethod: "PIX", client: { name: "João" } });
    expect(first.body.data.items.map((i: { name: string; priceCents: number }) => [i.name, i.priceCents])).toEqual([["Disfarçado na máquina", 5000], ["Barba simples", 1500]]);
    expect(first.headers["x-history-action"]).toBeTruthy();

    // Price typed by hand (a discount), the same client typed in another case.
    const second = await send(a, "post", "/appointments", { items: [{ serviceId: corte.id, priceCents: 4500 }], paymentMethod: "CASH", clientName: "joão", time: "08:15" });
    expect(second.body.data.client.id).toBe(first.body.data.client.id);

    const day = (await a.agent.get("/api/v1/appointments")).body.data;
    expect(day.appointments.map((x: { time: string }) => x.time)).toEqual(["08:15", "10:00"]);
    expect(day.closing.totalCents).toBe(11000);
    expect(day.closing.count).toBe(2);
    expect(day.closing.byPayment.find((p: { method: string }) => p.method === "PIX").totalCents).toBe(6500);
    expect(day.closing.byPayment.find((p: { method: string }) => p.method === "CASH").totalCents).toBe(4500);

    const clients = (await a.agent.get("/api/v1/clients")).body.data;
    expect(clients).toEqual([{ id: first.body.data.client.id, name: "João", visits: 2, totalCents: 11000, lastVisit: today(), daysAway: 0, gone: false }]);
    const top = (await a.agent.get("/api/v1/appointments/top-services")).body.data;
    expect(top[0]).toEqual({ serviceId: corte.id, count: 2 });
  });

  it("lists another day and refuses a future date", async () => {
    const { a, send, service } = await setup();
    const corte = await service("Corte", 3000);
    const yesterday = addDays(today(), -1);
    expect((await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "DEBIT", date: yesterday, time: "18:00" })).status).toBe(201);
    expect((await a.agent.get(`/api/v1/appointments?date=${yesterday}`)).body.data.appointments).toHaveLength(1);
    expect((await a.agent.get("/api/v1/appointments")).body.data.appointments).toHaveLength(0);
    const future = await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "PIX", date: addDays(today(), 1) });
    expect(future.status).toBe(422);
    expect(future.body.fields.date).toBe("A data não pode ser no futuro.");
    expect((await send(a, "post", "/appointments", { items: [], paymentMethod: "PIX" })).status).toBe(422);
    expect((await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "CHEQUE" })).status).toBe(422);
  });

  it("edits and deletes through the Histórico, and undo brings everything back", async () => {
    const { a, b, send, service } = await setup();
    const corte = await service("Corte", 3000);
    const barba = await service("Barba", 1500);
    const created = (await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "PIX", clientName: "Caio", note: "volta em 15 dias" })).body.data;

    const edited = await send(a, "put", `/appointments/${created.id}`, { items: [{ serviceId: corte.id }, { serviceId: barba.id }], paymentMethod: "CREDIT" });
    expect(edited.body.data).toMatchObject({ totalCents: 4500, paymentMethod: "CREDIT", client: { name: "Caio" }, note: "volta em 15 dias", time: created.time });
    const editId = edited.headers["x-history-action"];

    const mine = (await a.agent.get("/api/v1/history")).body.data;
    expect(mine.map((h: { summary: string }) => h.summary)).toEqual([
      `Editou o atendimento de ${today().slice(8, 10)}/${today().slice(5, 7)} ${created.time}: total de R$ 30,00 para R$ 45,00, pagamento de Pix para Crédito`,
      "Lançou atendimento: Corte · R$ 30,00 · Pix",
    ]);
    // B never sees A's actions, and the shop's history has no appointment in it.
    expect((await b.agent.get("/api/v1/history")).body.data).toEqual([]);
    expect((await b.agent.get("/api/v1/history?scope=shop")).body.data.some((h: { summary: string }) => h.summary.includes("atendimento"))).toBe(false);

    expect((await send(a, "post", `/history/${editId}/undo`)).status).toBe(200);
    const restored = (await a.agent.get(`/api/v1/appointments/${created.id}`)).body.data;
    expect(restored).toMatchObject({ totalCents: 3000, paymentMethod: "PIX" });
    expect(restored.items.map((i: { name: string }) => i.name)).toEqual(["Corte"]);

    const removed = await send(a, "delete", `/appointments/${created.id}`);
    expect(removed.status).toBe(204);
    expect((await a.agent.get(`/api/v1/appointments/${created.id}`)).status).toBe(404);
    expect((await send(a, "post", `/history/${removed.headers["x-history-action"]}/undo`)).status).toBe(200);
    const back = (await a.agent.get(`/api/v1/appointments/${created.id}`)).body.data;
    expect(back).toMatchObject({ totalCents: 3000, client: { name: "Caio" }, note: "volta em 15 dias" });
    expect(back.items).toHaveLength(1);
  });

  it("undoing a launch removes the appointment but keeps the client's name for suggestions", async () => {
    const { a, send, service } = await setup();
    const corte = await service("Corte", 3000);
    const res = await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "PIX", clientName: "Pedro" });
    expect((await send(a, "post", `/history/${res.headers["x-history-action"]}/undo`)).status).toBe(200);
    expect((await a.agent.get("/api/v1/appointments")).body.data.appointments).toEqual([]);
    expect((await a.agent.get("/api/v1/clients")).body.data).toEqual([expect.objectContaining({ name: "Pedro", visits: 0 })]);
  });

  it("a service that is used cannot be un-created by undoing its creation", async () => {
    const { a, send } = await setup();
    const created = await send(a, "post", "/services", { name: "Corte", priceCents: 3000 });
    await send(a, "post", "/appointments", { items: [{ serviceId: created.body.data.id }], paymentMethod: "PIX" });
    const undo = await send(a, "post", `/history/${created.headers["x-history-action"]}/undo`);
    expect(undo.status).toBe(409);
    expect(await prisma.service.count()).toBe(1);
  });

  it("deleting the account takes the barber's appointments and clients, never the partner's", async () => {
    const { a, b, send, service } = await setup();
    const corte = await service("Corte", 3000);
    await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "PIX", clientName: "Do A" });
    await send(b, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "PIX", clientName: "Do B" });
    const exported = (await a.agent.get("/api/v1/me/export")).body;
    const text = JSON.stringify(exported);
    expect(text).toContain("Do A");
    expect(text).not.toContain("Do B");
    await prisma.user.delete({ where: { id: a.user.id } }).catch(async () => {
      await prisma.historyAction.deleteMany({ where: { userId: a.user.id, scope: "INDIVIDUAL" } });
      await prisma.user.delete({ where: { id: a.user.id } });
    });
    expect((await prisma.appointment.findMany()).map((x) => x.userId)).toEqual([b.user.id]);
    expect((await prisma.client.findMany()).map((x) => x.name)).toEqual(["Do B"]);
  });
});
