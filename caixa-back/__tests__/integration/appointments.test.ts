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
    expect(clients).toEqual([{ id: first.body.data.client.id, name: "João", number: first.body.data.client.number, note: null, phone: null, visits: 2, totalCents: 11000, lastVisit: today(), daysAway: 0, gone: false }]);
    const top = (await a.agent.get("/api/v1/appointments/top-services")).body.data;
    expect(top[0]).toEqual({ serviceId: corte.id, count: 2 });
  });

  it("split payment: each part closes in its method; the second part must be smaller and in another method", async () => {
    const { a, send, service } = await setup();
    const corte = await service("Corte", 3500);
    const bad = await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "PIX", split: { method: "PIX", amountCents: 1000 } });
    expect(bad.body.fields.split).toBe("Escolha outra forma para a segunda parte.");
    const big = await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "PIX", split: { method: "CASH", amountCents: 3500 } });
    expect(big.body.fields.split).toBe("A segunda parte precisa ser menor que o total.");
    const ok = await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "PIX", split: { method: "CASH", amountCents: 1500 } });
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({ totalCents: 3500, split: { method: "CASH", amountCents: 1500 }, payments: [{ method: "PIX", amountCents: 2000 }, { method: "CASH", amountCents: 1500 }] });
    const closing = (await a.agent.get("/api/v1/appointments")).body.data.closing;
    expect(closing.byPayment.find((p: { method: string }) => p.method === "PIX")).toMatchObject({ totalCents: 2000, count: 1 });
    expect(closing.byPayment.find((p: { method: string }) => p.method === "CASH")).toMatchObject({ totalCents: 1500, count: 1 });
    expect((await a.agent.get("/api/v1/history?scope=me")).body.data[0].summary).toBe("Lançou atendimento: Corte · R$ 35,00 · Pix R$ 20,00 + Dinheiro R$ 15,00");
    // Editing without the split takes it out.
    const edited = await send(a, "put", `/appointments/${ok.body.data.id}`, { items: [{ serviceId: corte.id }], paymentMethod: "CASH" });
    expect(edited.body.data).toMatchObject({ split: null, payments: [{ method: "CASH", amountCents: 3500 }], edited: false });
  });

  it("cortesia: counts as an appointment with no money and no payment method", async () => {
    const { a, send, service } = await setup();
    const corte = await service("Corte", 3500);
    expect((await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], courtesy: true, paymentMethod: "PIX" })).status).toBe(422);
    expect((await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }] })).body.fields.paymentMethod).toBe("Escolha a forma de pagamento.");
    const free = await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], courtesy: true, clientName: "Primo" });
    expect(free.status).toBe(201);
    expect(free.body.data).toMatchObject({ totalCents: 0, paymentMethod: null, courtesy: true, payments: [] });
    expect(free.body.data.items[0].priceCents).toBe(0);
    await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "PIX", time: "09:00" });
    const closing = (await a.agent.get("/api/v1/appointments")).body.data.closing;
    expect(closing).toMatchObject({ totalCents: 3500, count: 2, courtesyCount: 1 });
    const report = (await a.agent.get("/api/v1/reports?preset=today")).body.data;
    expect(report.totals).toMatchObject({ revenueCents: 3500, count: 2, courtesyCount: 1, averageTicketCents: 3500 });
    expect((await a.agent.get("/api/v1/history?scope=me")).body.data[1].summary).toBe("Lançou atendimento: Corte · cortesia");
  });

  it("warns about the same appointment launched a moment ago; allowDuplicate saves it anyway", async () => {
    const { a, send, service } = await setup();
    const corte = await service("Corte", 3500);
    const body = { items: [{ serviceId: corte.id }], paymentMethod: "PIX", time: "14:00", clientName: "Léo" };
    expect((await send(a, "post", "/appointments", body)).status).toBe(201);
    const again = await send(a, "post", "/appointments", body);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe("DUPLICATE");
    expect(again.body.message).toBe("Você já lançou esse mesmo atendimento às 14:00.");
    // Another client, another time or another payment is not a repeat.
    expect((await send(a, "post", "/appointments", { ...body, clientName: "Rafa" })).status).toBe(201);
    expect((await send(a, "post", "/appointments", { ...body, allowDuplicate: true })).status).toBe(201);
    expect(await prisma.appointment.count()).toBe(3);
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

describe("clientes: renomear e juntar", () => {
  it("renames a client without changing their code; to another's name only with a different Como lembrar", async () => {
    const { a, send } = await setup();
    const joao = (await send(a, "post", "/clients", { name: "Joao", note: "da rua 10" })).body.data;
    await send(a, "post", "/clients", { name: "João", note: "da rua 10" });
    expect((await send(a, "patch", `/clients/${joao.id}`, { name: "João", note: "da rua 10" })).body.fields.note).toBe("Você já tem “João” (da rua 10). Escreva outro jeito de lembrar deste.");
    expect((await send(a, "patch", `/clients/${joao.id}`, { name: "João", note: "da rua 12" })).body.data).toEqual({ ...joao, name: "João", note: "da rua 12" });
    expect((await a.agent.get("/api/v1/history?scope=me")).body.data[0].summary).toBe("Renomeou o cliente “Joao” para “João”");
  });

  it("registers namesakes with distinct codes and links appointments and debts by client id", async () => {
    const { a, b, send, service } = await setup();
    const corte = await service("Corte", 3000);
    const first = await send(a, "post", "/clients", { name: "João Silva", note: "o alto" });
    const second = await send(a, "post", "/clients", { name: "João Silva", note: "irmão do Ian" });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const joao = first.body.data;
    const other = second.body.data;
    expect(joao.number).not.toBe(other.number);
    expect((await a.agent.get("/api/v1/clients")).body.data).toEqual(expect.arrayContaining([
      expect.objectContaining({ ...joao, visits: 0 }),
      expect.objectContaining({ ...other, visits: 0 }),
    ]));
    const cut = { items: [{ serviceId: corte.id }], paymentMethod: "PIX" };
    expect((await send(a, "post", "/appointments", { ...cut, clientName: "João Silva" })).status).toBe(422);
    expect((await send(b, "post", "/appointments", { ...cut, clientId: joao.id })).status).toBe(404);
    expect((await send(a, "post", "/appointments", { ...cut, clientId: joao.id })).body.data.client).toEqual(joao);
    expect((await send(a, "post", "/appointments", { ...cut, clientId: other.id, date: addDays(today(), -31), time: "10:00" })).status).toBe(201);
    const reports = (await a.agent.get("/api/v1/reports?preset=today")).body.data;
    expect(reports.topClients).toMatchObject([{ id: joao.id, name: joao.name, note: joao.note }]);
    expect(reports.goneClients).toMatchObject([{ id: other.id, name: other.name, note: other.note }]);
    expect((await b.agent.get("/api/v1/reports?preset=today")).body.data).toMatchObject({ topClients: [], goneClients: [] });
    expect((await send(b, "post", "/pimenta/entries", { clientId: other.id, amountCents: 1000 })).status).toBe(404);
    const fiado = await send(a, "post", "/pimenta/entries", { clientId: other.id, amountCents: 1000 });
    expect(fiado.body.data).toMatchObject({ client: other, balanceCents: 1000 });
    expect((await a.agent.get(`/api/v1/pimenta/clients/${joao.id}`)).body.data.balanceCents).toBe(0);
  });

  it("Como lembrar is required and tells namesakes apart; WhatsApp with the country code, one client per number", async () => {
    const { a, b, send } = await setup();
    expect((await send(a, "post", "/clients", { name: "Luan" })).body.fields.note).toBe("Diga como lembrar dele (ex.: da rua 10, irmão do Ian, o gordo).");
    expect((await send(a, "post", "/clients", { name: "Luan", note: "  " })).body.fields.note).toBe("Diga como lembrar dele (ex.: da rua 10, irmão do Ian, o gordo).");
    const luan = await send(a, "post", "/clients", { name: "Luan", note: "o gordo", phone: "(21) 99999-8888" });
    expect(luan.status).toBe(201);
    expect(luan.body.data).toMatchObject({ name: "Luan", note: "o gordo", phone: "5521999998888" });

    const da10 = await send(a, "post", "/clients", { name: "luan", note: "da rua 10" });
    expect(da10.status).toBe(201);
    expect((await send(a, "post", "/clients", { name: "Luan", note: "O  Gordo" })).body.fields.note).toBe("Você já tem “Luan” (o gordo), “luan” (da rua 10). Escreva outro jeito de lembrar deste.");
    // The partner has their own clients: the same name, note and number are fine there.
    expect((await send(b, "post", "/clients", { name: "Luan", note: "o gordo", phone: "21999998888" })).status).toBe(201);

    expect((await send(a, "post", "/clients", { name: "Ian", note: "da esquina", phone: "+55 21 99999-8888" })).body.fields.phone).toBe("Esse WhatsApp já é de “Luan” (o gordo).");
    expect((await send(a, "post", "/clients", { name: "Ian", note: "da esquina", phone: "99999-8888" })).body.fields.phone).toBe("Use o número com DDD, por exemplo (21) 99999-8888.");
    expect((await send(a, "post", "/clients", { name: "Ian", note: "da esquina", phone: "021 3333-4444" })).body.data.phone).toBe("552133334444");

    // Editing keeps the WhatsApp when it is left out; an empty one clears it.
    const id = da10.body.data.id;
    expect((await send(a, "patch", `/clients/${id}`, { name: "Luan", note: "da rua 10", phone: "21 98888-7777" })).body.data).toMatchObject({ name: "Luan", phone: "5521988887777" });
    expect((await send(a, "patch", `/clients/${id}`, { name: "Luan", note: "da rua 10" })).body.data.phone).toBe("5521988887777");
    expect((await send(a, "patch", `/clients/${id}`, { name: "Luan", note: "da rua 10", phone: "" })).body.data.phone).toBeNull();
    expect((await a.agent.get("/api/v1/history?scope=me")).body.data[0].summary).toBe("Editou o cliente “Luan”");
  });

  it("joining keeps the WhatsApp of the one that goes away when the other has none", async () => {
    const { a, send } = await setup();
    const from = (await send(a, "post", "/clients", { name: "Ian", note: "da barbearia velha", phone: "21977776666" })).body.data;
    const into = (await send(a, "post", "/clients", { name: "Ian Souza", note: "do centro" })).body.data;
    await send(a, "post", `/clients/${from.id}/merge`, { intoId: into.id });
    expect((await a.agent.get("/api/v1/clients")).body.data).toEqual([expect.objectContaining({ id: into.id, note: "do centro", phone: "5521977776666" })]);
  });

  it("joins two clients: the visits move, one goes away, and Desfazer separates them again", async () => {
    const { a, send, service } = await setup();
    const corte = await service("Corte", 3000);
    const first = (await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "PIX", clientName: "Joao", time: "09:00" })).body.data.client;
    const second = (await send(a, "post", "/appointments", { items: [{ serviceId: corte.id }], paymentMethod: "CASH", clientName: "João", time: "10:00" })).body.data.client;
    expect(first.id).not.toBe(second.id);
    const res = await send(a, "post", `/clients/${first.id}/merge`, { intoId: second.id });
    expect(res.body.data).toEqual({ id: second.id, name: "João", moved: 1 });
    const clients = (await a.agent.get("/api/v1/clients")).body.data;
    expect(clients).toHaveLength(1);
    expect(clients[0]).toMatchObject({ name: "João", visits: 2, totalCents: 6000 });
    const action = (await a.agent.get("/api/v1/history?scope=me")).body.data[0];
    expect(action.summary).toBe("Juntou o cliente “Joao” a outro (1 atendimento)");
    expect((await send(a, "post", `/history/${action.id}/undo`)).status).toBe(200);
    expect((await a.agent.get("/api/v1/clients")).body.data).toHaveLength(2);
    expect((await send(a, "post", `/clients/${second.id}/merge`, { intoId: second.id })).status).toBe(422);
  });
});
