import { expect } from "vitest";
import { prisma } from "../../src/database/prisma.ts";
import type { Shop } from "@prisma/client";
import { ORIGIN, inviteTokenOf, type TestUser, type twoPartnersAndStranger } from "./helpers.ts";

type Fixture = Awaited<ReturnType<typeof twoPartnersAndStranger>>;
type IsolationCase = (fixture: Fixture) => Promise<void>;

/**
 * One isolation case per "shop" and "individual" route (see route-access.ts).
 * Each runs on the fixture `twoPartnersAndStranger()`:
 *   A and B partners of shop 1, C alone in shop 2, D signed in without a shop.
 * It must prove that C (another shop) and D (no shop) reach nothing of shop 1,
 * and, for individual routes, that B gets 404 or an empty list on A's data.
 */
export const ISOLATION_CASES: Record<string, IsolationCase> = {
  "GET /shop": async ({ c, d, shop1 }) => {
    const res = await c.agent.get("/api/v1/shop");
    expect(res.status).toBe(200);
    const text = JSON.stringify(res.body);
    for (const leak of [shop1.id, "Barbearia Um", "Ana Sócia", "Bruno Sócio"]) expect(text).not.toContain(leak);
    expect((await d.agent.get("/api/v1/shop")).body.code).toBe("NO_SHOP");
  },

  "PATCH /shop": async ({ c, d, shop1 }) => {
    // The shop is the requester's: a shop id in the body changes nothing.
    expect((await c.agent.patch("/api/v1/shop").set("Origin", ORIGIN).send({ name: "Invadida", id: shop1.id })).status).toBe(200);
    expect((await d.agent.patch("/api/v1/shop").set("Origin", ORIGIN).send({ name: "Invadida" })).status).toBe(403);
    expect((await prisma.shop.findUnique({ where: { id: shop1.id } }))?.name).toBe("Barbearia Um");
  },

  "POST /shop/invite": async ({ c, d, shop1, shop2 }) => {
    const res = await c.agent.post("/api/v1/shop/invite").set("Origin", ORIGIN).send({ shopId: shop1.id });
    expect(res.status).toBe(201);
    expect((await prisma.shopInvite.findMany()).map((i) => i.shopId)).toEqual([shop2.id]);
    expect((await d.agent.post("/api/v1/shop/invite").set("Origin", ORIGIN).send()).status).toBe(403);
  },

  "DELETE /shop/invite": async ({ a, c, d }) => {
    const { url } = (await a.agent.post("/api/v1/shop/invite").set("Origin", ORIGIN).send()).body.data;
    expect((await c.agent.delete("/api/v1/shop/invite").set("Origin", ORIGIN).send()).status).toBe(204);
    expect((await d.agent.delete("/api/v1/shop/invite").set("Origin", ORIGIN).send()).status).toBe(403);
    // A's link still works.
    const preview = await a.agent.post("/api/v1/invites/preview").set("Origin", ORIGIN).send({ token: inviteTokenOf(url) });
    expect(preview.status).toBe(200);
  },

  "GET /history": async ({ a, b, c, d, shop1 }) => {
    await a.agent.patch("/api/v1/shop").set("Origin", ORIGIN).send({ name: "Crias" });
    await individualActionOf(a, shop1);
    // B: A's individual action never shows up; the shop's does.
    expect((await b.agent.get("/api/v1/history")).body.data).toEqual([]);
    expect((await b.agent.get("/api/v1/history?scope=shop")).body.data.map((h: { summary: string }) => h.summary)).toEqual(["Mudou o nome da barbearia de “Barbearia Um” para “Crias”"]);
    // C and D: nothing at all.
    for (const scope of ["me", "shop"]) expect((await c.agent.get(`/api/v1/history?scope=${scope}`)).body.data).toEqual([]);
    expect((await d.agent.get("/api/v1/history")).status).toBe(403);
  },

  "POST /history/:id/undo": async (ctx) => undoCase(ctx, "undo"),
  "POST /history/:id/undo-from": async (ctx) => undoCase(ctx, "undo-from"),

  // ───── Serviços (shop level): partners share the list; another shop never reaches it ─────

  "GET /services": async ({ a, b, c, d }) => {
    await serviceOf(a, "Corte Um");
    expect((await b.agent.get("/api/v1/services")).body.data.map((s: { name: string }) => s.name)).toEqual(["Corte Um"]);
    expect((await c.agent.get("/api/v1/services")).body.data).toEqual([]);
    expect((await d.agent.get("/api/v1/services")).status).toBe(403);
  },

  "POST /services": async ({ c, d, shop1, shop2 }) => {
    // A shop id in the body is refused (strict body); the service goes to the requester's shop.
    expect((await c.agent.post("/api/v1/services").set("Origin", ORIGIN).send({ name: "Corte", priceCents: 3000, shopId: shop1.id })).status).toBe(422);
    expect((await c.agent.post("/api/v1/services").set("Origin", ORIGIN).send({ name: "Corte", priceCents: 3000 })).status).toBe(201);
    expect((await prisma.service.findMany()).map((s) => s.shopId)).toEqual([shop2.id]);
    expect((await d.agent.post("/api/v1/services").set("Origin", ORIGIN).send({ name: "Corte", priceCents: 3000 })).status).toBe(403);
  },

  "PUT /services/order": async ({ a, c, d }) => {
    const one = await serviceOf(a, "Corte Um");
    const two = await serviceOf(a, "Barba Um");
    expect((await c.agent.put("/api/v1/services/order").set("Origin", ORIGIN).send({ ids: [two.id, one.id] })).status).toBe(422);
    expect((await d.agent.put("/api/v1/services/order").set("Origin", ORIGIN).send({ ids: [two.id, one.id] })).status).toBe(403);
    expect((await prisma.service.findUnique({ where: { id: one.id } }))?.position).toBe(0);
  },

  "PATCH /services/:id": async ({ a, c, d }) => {
    const service = await serviceOf(a, "Corte Um");
    expect((await c.agent.patch(`/api/v1/services/${service.id}`).set("Origin", ORIGIN).send({ priceCents: 1 })).status).toBe(404);
    expect((await d.agent.patch(`/api/v1/services/${service.id}`).set("Origin", ORIGIN).send({ priceCents: 1 })).status).toBe(403);
    expect((await prisma.service.findUnique({ where: { id: service.id } }))?.priceCents).toBe(3000);
  },

  "DELETE /services/:id": async ({ a, c, d }) => {
    const service = await serviceOf(a, "Corte Um");
    expect((await c.agent.delete(`/api/v1/services/${service.id}`).set("Origin", ORIGIN).send()).status).toBe(404);
    expect((await d.agent.delete(`/api/v1/services/${service.id}`).set("Origin", ORIGIN).send()).status).toBe(403);
    expect(await prisma.service.findUnique({ where: { id: service.id } })).not.toBeNull();
  },

  // ───── Atendimentos and clientes (individual): only the barber who did them ─────

  "GET /appointments": async ({ a, b, c, d }) => {
    await appointmentOf(a);
    const mine = (await a.agent.get("/api/v1/appointments")).body.data;
    expect(mine.appointments).toHaveLength(1);
    for (const other of [b, c]) {
      const res = await other.agent.get("/api/v1/appointments");
      expect(res.status).toBe(200);
      expect(res.body.data.appointments).toEqual([]);
      expect(res.body.data.closing.totalCents).toBe(0);
      expect(JSON.stringify(res.body)).not.toContain("João da Ana");
    }
    expect((await d.agent.get("/api/v1/appointments")).status).toBe(403);
  },

  "GET /appointments/top-services": async ({ a, b, c, d }) => {
    await appointmentOf(a);
    expect((await a.agent.get("/api/v1/appointments/top-services")).body.data).toHaveLength(1);
    for (const other of [b, c]) expect((await other.agent.get("/api/v1/appointments/top-services")).body.data).toEqual([]);
    expect((await d.agent.get("/api/v1/appointments/top-services")).status).toBe(403);
  },

  "GET /clients": async ({ a, b, c, d }) => {
    await appointmentOf(a);
    expect((await a.agent.get("/api/v1/clients")).body.data.map((x: { name: string }) => x.name)).toEqual(["João da Ana"]);
    for (const other of [b, c]) expect((await other.agent.get("/api/v1/clients")).body.data).toEqual([]);
    expect((await d.agent.get("/api/v1/clients")).status).toBe(403);
  },

  "POST /clients": async ({ a, b, c, d }) => {
    const create = (member: TestUser) => member.agent.post("/api/v1/clients").set("Origin", ORIGIN).send({ name: "João", note: "da rua 12" });
    for (const member of [a, b, c]) expect((await create(member)).status).toBe(201);
    expect((await create(d)).status).toBe(403);
    for (const member of [a, b, c]) expect((await member.agent.get("/api/v1/clients")).body.data).toHaveLength(1);
  },

  "PATCH /clients/:id": async ({ a, b, c, d }) => {
    await appointmentOf(a);
    const client = await prisma.client.findFirstOrThrow({ where: { userId: a.user.id } });
    for (const other of [b, c]) expect((await other.agent.patch(`/api/v1/clients/${client.id}`).set("Origin", ORIGIN).send({ name: "Invadido", note: "x" })).status).toBe(404);
    expect((await d.agent.patch(`/api/v1/clients/${client.id}`).set("Origin", ORIGIN).send({ name: "Invadido", note: "x" })).status).toBe(403);
    expect((await prisma.client.findUnique({ where: { id: client.id } }))?.name).toBe("João da Ana");
  },

  "POST /clients/:id/merge": async ({ a, b, c, d }) => {
    await appointmentOf(a);
    const client = await prisma.client.findFirstOrThrow({ where: { userId: a.user.id } });
    // B's own client cannot swallow A's (nor A's go into B's): each sees only their own.
    const mine = await prisma.client.create({ data: { shopId: client.shopId, userId: b.user.id, name: "Cliente do Bruno" } });
    expect((await b.agent.post(`/api/v1/clients/${mine.id}/merge`).set("Origin", ORIGIN).send({ intoId: client.id })).status).toBe(404);
    expect((await b.agent.post(`/api/v1/clients/${client.id}/merge`).set("Origin", ORIGIN).send({ intoId: mine.id })).status).toBe(404);
    expect((await c.agent.post(`/api/v1/clients/${client.id}/merge`).set("Origin", ORIGIN).send({ intoId: mine.id })).status).toBe(404);
    expect((await d.agent.post(`/api/v1/clients/${client.id}/merge`).set("Origin", ORIGIN).send({ intoId: mine.id })).status).toBe(403);
    expect(await prisma.client.count()).toBe(2);
  },

  "GET /onboarding": async ({ a, b, c, d }) => {
    await appointmentOf(a); // also gives shop 1 a service
    const done = async (member: TestUser) =>
      Object.fromEntries(((await member.agent.get("/api/v1/onboarding")).body.data.steps as { id: string; done: boolean }[]).map((s) => [s.id, s.done]));
    expect(await done(a)).toMatchObject({ services: true, partner: true, appointment: true });
    expect(await done(b)).toMatchObject({ services: true, appointment: false }); // A's appointment is A's
    expect(await done(c)).toMatchObject({ services: false, partner: false, appointment: false });
    expect((await d.agent.get("/api/v1/onboarding")).status).toBe(403);
  },

  "GET /reports": async ({ a, b, c, d }) => {
    await appointmentOf(a);
    await expenseOf(a, 1000); // shared: B's part shows in B's profit, A's revenue never does
    expect((await a.agent.get("/api/v1/reports")).body.data.totals.revenueCents).toBe(3000);
    for (const other of [b, c]) {
      const report = (await other.agent.get("/api/v1/reports")).body.data;
      expect(report.totals).toEqual({ revenueCents: 0, count: 0, courtesyCount: 0, averageTicketCents: null });
      expect(report.byService).toEqual([]);
      expect(report.topClients).toEqual([]);
      expect(report.goneClients).toEqual([]);
      expect(JSON.stringify(report)).not.toContain("João da Ana");
    }
    expect((await b.agent.get("/api/v1/reports")).body.data.profit).toEqual({ revenueCents: 0, mySharedExpensesCents: 500, profitCents: -500 });
    expect((await c.agent.get("/api/v1/reports")).body.data.profit.mySharedExpensesCents).toBe(0);
    expect((await d.agent.get("/api/v1/reports")).status).toBe(403);
  },

  "POST /appointments": async ({ a, b, c, d }) => {
    const service = await serviceOf(a, "Corte Um");
    const body = { items: [{ serviceId: service.id }], paymentMethod: "PIX" };
    // B cannot launch in A's name: the barber comes from the session, and a userId in the body is refused.
    expect((await b.agent.post("/api/v1/appointments").set("Origin", ORIGIN).send({ ...body, userId: a.user.id })).status).toBe(422);
    expect((await b.agent.post("/api/v1/appointments").set("Origin", ORIGIN).send(body)).status).toBe(201);
    expect((await prisma.appointment.findMany()).map((x) => x.userId)).toEqual([b.user.id]);
    // C (another shop) cannot use shop 1's service.
    expect((await c.agent.post("/api/v1/appointments").set("Origin", ORIGIN).send(body)).status).toBe(422);
    expect((await d.agent.post("/api/v1/appointments").set("Origin", ORIGIN).send(body)).status).toBe(403);
  },

  "GET /appointments/:id": async ({ a, b, c, d }) => {
    const appointment = await appointmentOf(a);
    expect((await a.agent.get(`/api/v1/appointments/${appointment.id}`)).status).toBe(200);
    for (const other of [b, c]) expect((await other.agent.get(`/api/v1/appointments/${appointment.id}`)).status).toBe(404);
    expect((await d.agent.get(`/api/v1/appointments/${appointment.id}`)).status).toBe(403);
  },

  "PUT /appointments/:id": async ({ a, b, c, d }) => {
    const appointment = await appointmentOf(a);
    const body = { items: [{ serviceId: appointment.items[0]?.serviceId, priceCents: 1 }], paymentMethod: "CASH" };
    for (const other of [b, c]) expect((await other.agent.put(`/api/v1/appointments/${appointment.id}`).set("Origin", ORIGIN).send(body)).status).toBe(404);
    expect((await d.agent.put(`/api/v1/appointments/${appointment.id}`).set("Origin", ORIGIN).send(body)).status).toBe(403);
    expect((await prisma.appointment.findUnique({ where: { id: appointment.id } }))?.totalCents).toBe(3000);
  },

  "DELETE /appointments/:id": async ({ a, b, c, d }) => {
    const appointment = await appointmentOf(a);
    for (const other of [b, c]) expect((await other.agent.delete(`/api/v1/appointments/${appointment.id}`).set("Origin", ORIGIN).send()).status).toBe(404);
    expect((await d.agent.delete(`/api/v1/appointments/${appointment.id}`).set("Origin", ORIGIN).send()).status).toBe(403);
    expect(await prisma.appointment.findUnique({ where: { id: appointment.id } })).not.toBeNull();
  },

  // ───── Livro da Pimenta (individual): only the barber who wrote it; B, C and D never reach it ─────

  "GET /pimenta": async ({ a, b, c, d }) => {
    await fiadoOf(a);
    expect((await a.agent.get("/api/v1/pimenta")).body.data.totalCents).toBe(3000);
    for (const other of [b, c]) {
      const res = await other.agent.get("/api/v1/pimenta");
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ totalCents: 0, clients: [] });
      expect(JSON.stringify(res.body)).not.toContain("Fiado da Ana");
    }
    expect((await d.agent.get("/api/v1/pimenta")).status).toBe(403);
  },

  "GET /pimenta/clients/:id": async ({ a, b, c, d }) => {
    const { clientId } = await fiadoOf(a);
    expect((await a.agent.get(`/api/v1/pimenta/clients/${clientId}`)).body.data.balanceCents).toBe(3000);
    for (const other of [b, c]) expect((await other.agent.get(`/api/v1/pimenta/clients/${clientId}`)).status).toBe(404);
    expect((await d.agent.get(`/api/v1/pimenta/clients/${clientId}`)).status).toBe(403);
  },

  "POST /pimenta/entries": async ({ a, b, c, d }) => {
    await fiadoOf(a);
    // B writing the same name gets a client of their own: A's book does not change.
    for (const other of [b, c]) expect((await other.agent.post("/api/v1/pimenta/entries").set("Origin", ORIGIN).send({ clientName: "Fiado da Ana", amountCents: 500 })).status).toBe(201);
    expect((await a.agent.get("/api/v1/pimenta")).body.data.totalCents).toBe(3000);
    expect((await d.agent.post("/api/v1/pimenta/entries").set("Origin", ORIGIN).send({ clientName: "X", amountCents: 500 })).status).toBe(403);
    // A user id or shop id in the body is refused (strict body).
    expect((await b.agent.post("/api/v1/pimenta/entries").set("Origin", ORIGIN).send({ clientName: "X", amountCents: 500, userId: a.user.id })).status).toBe(422);
  },

  "PATCH /pimenta/entries/:id": async ({ a, b, c, d }) => {
    const { entryId } = await fiadoOf(a);
    for (const other of [b, c]) expect((await other.agent.patch(`/api/v1/pimenta/entries/${entryId}`).set("Origin", ORIGIN).send({ amountCents: 1 })).status).toBe(404);
    expect((await d.agent.patch(`/api/v1/pimenta/entries/${entryId}`).set("Origin", ORIGIN).send({ amountCents: 1 })).status).toBe(403);
    expect((await prisma.tabEntry.findUnique({ where: { id: entryId } }))?.amountCents).toBe(3000);
  },

  "DELETE /pimenta/entries/:id": async ({ a, b, c, d }) => {
    const { entryId } = await fiadoOf(a);
    for (const other of [b, c]) expect((await other.agent.delete(`/api/v1/pimenta/entries/${entryId}`).set("Origin", ORIGIN).send()).status).toBe(404);
    expect((await d.agent.delete(`/api/v1/pimenta/entries/${entryId}`).set("Origin", ORIGIN).send()).status).toBe(403);
    expect(await prisma.tabEntry.findUnique({ where: { id: entryId } })).not.toBeNull();
  },

  "POST /pimenta/payments": async ({ a, b, c, d }) => {
    const { clientId } = await fiadoOf(a);
    // Another barber cannot mark A's client as paid (the client is not found in their book).
    for (const other of [b, c]) expect((await other.agent.post("/api/v1/pimenta/payments").set("Origin", ORIGIN).send({ clientId, amountCents: 1000, method: "PIX" })).status).toBe(404);
    expect((await d.agent.post("/api/v1/pimenta/payments").set("Origin", ORIGIN).send({ clientId, amountCents: 1000, method: "PIX" })).status).toBe(403);
    expect(await prisma.tabPayment.count()).toBe(0);
  },

  "DELETE /pimenta/payments/:id": async ({ a, b, c, d }) => {
    const { clientId } = await fiadoOf(a);
    await a.agent.post("/api/v1/pimenta/payments").set("Origin", ORIGIN).send({ clientId, amountCents: 1000, method: "PIX" });
    const payment = await prisma.tabPayment.findFirstOrThrow();
    for (const other of [b, c]) expect((await other.agent.delete(`/api/v1/pimenta/payments/${payment.id}`).set("Origin", ORIGIN).send()).status).toBe(404);
    expect((await d.agent.delete(`/api/v1/pimenta/payments/${payment.id}`).set("Origin", ORIGIN).send()).status).toBe(403);
    expect(await prisma.tabPayment.count()).toBe(1);
  },

  "POST /shop/leave": async ({ a, b, c, d, shop1 }) => {
    // C leaving its own shop never touches shop 1; D has no shop to leave.
    expect((await c.agent.post("/api/v1/shop/leave").set("Origin", ORIGIN).send({ shopId: shop1.id })).status).toBe(204);
    expect((await d.agent.post("/api/v1/shop/leave").set("Origin", ORIGIN).send()).status).toBe(403);
    expect(await prisma.shopMember.count({ where: { shopId: shop1.id, leftAt: null } })).toBe(2);
    // With a balance pending, A cannot leave (B would lose track of it).
    await expenseOf(a, 3000);
    expect((await a.agent.post("/api/v1/shop/leave").set("Origin", ORIGIN).send()).status).toBe(409);
    expect((await b.agent.post("/api/v1/shop/leave").set("Origin", ORIGIN).send()).status).toBe(409);
  },

  // ───── Contas da barbearia (shared): both partners see them; another shop never does ─────

  "GET /shared": async ({ a, b, c, d }) => {
    await appointmentOf(a); // A's own revenue never shows up in the shared screen
    await expenseOf(a, 3200);
    const shared = (await b.agent.get("/api/v1/shared")).body.data;
    expect(shared.expenses.map((e: { description: string }) => e.description)).toEqual(["Lâminas da Ana"]);
    expect(shared.balance.myNetCents).toBe(-1600);
    expect(JSON.stringify(shared)).not.toContain("João da Ana");
    expect(shared).not.toHaveProperty("appointments");
    const other = (await c.agent.get("/api/v1/shared")).body.data;
    expect(other.expenses).toEqual([]);
    expect(JSON.stringify(other)).not.toContain("Lâminas da Ana");
    expect((await d.agent.get("/api/v1/shared")).status).toBe(403);
  },

  "GET /shared/balance": async ({ a, b, c, d }) => {
    await expenseOf(a, 3200);
    expect((await b.agent.get("/api/v1/shared/balance")).body.data.debts).toEqual([
      { from: { id: b.user.id, name: "Bruno Sócio", isMe: true }, to: { id: a.user.id, name: "Ana Sócia", isMe: false }, amountCents: 1600 },
    ]);
    const other = (await c.agent.get("/api/v1/shared/balance")).body.data;
    expect(other.debts).toEqual([]);
    expect(JSON.stringify(other)).not.toContain("Ana Sócia");
    expect((await d.agent.get("/api/v1/shared/balance")).status).toBe(403);
  },

  "POST /shared/expenses": async ({ a, b, c, d, shop1 }) => {
    const body = { description: "Lâminas", category: "BLADES", amountCents: 3200 };
    // Nobody records a payment in another partner's name, or in another shop.
    expect((await b.agent.post("/api/v1/shared/expenses").set("Origin", ORIGIN).send({ ...body, paidById: a.user.id })).status).toBe(422);
    expect((await c.agent.post("/api/v1/shared/expenses").set("Origin", ORIGIN).send({ ...body, shopId: shop1.id })).status).toBe(422);
    expect((await c.agent.post("/api/v1/shared/expenses").set("Origin", ORIGIN).send(body)).status).toBe(201);
    expect(await prisma.shopExpense.count({ where: { shopId: shop1.id } })).toBe(0);
    expect((await d.agent.post("/api/v1/shared/expenses").set("Origin", ORIGIN).send(body)).status).toBe(403);
    expect((await a.agent.post("/api/v1/shared/expenses").set("Origin", ORIGIN).send(body)).status).toBe(201);
    expect((await prisma.shopExpense.findFirst({ where: { shopId: shop1.id } }))?.paidById).toBe(a.user.id);
  },

  "GET /shared/expenses/:id": async ({ a, b, c, d }) => {
    const expense = await expenseOf(a, 3200);
    expect((await b.agent.get(`/api/v1/shared/expenses/${expense.id}`)).status).toBe(200);
    expect((await c.agent.get(`/api/v1/shared/expenses/${expense.id}`)).status).toBe(404);
    expect((await d.agent.get(`/api/v1/shared/expenses/${expense.id}`)).status).toBe(403);
  },

  "PUT /shared/expenses/:id": async ({ a, b, c, d }) => {
    const expense = await expenseOf(a, 3200);
    const body = { description: "Outra", category: "OTHER", amountCents: 1 };
    expect((await b.agent.put(`/api/v1/shared/expenses/${expense.id}`).set("Origin", ORIGIN).send(body)).status).toBe(403);
    expect((await c.agent.put(`/api/v1/shared/expenses/${expense.id}`).set("Origin", ORIGIN).send(body)).status).toBe(404);
    expect((await d.agent.put(`/api/v1/shared/expenses/${expense.id}`).set("Origin", ORIGIN).send(body)).status).toBe(403);
    expect((await prisma.shopExpense.findUnique({ where: { id: expense.id } }))?.amountCents).toBe(3200);
  },

  "DELETE /shared/expenses/:id": async ({ a, b, c, d }) => {
    const expense = await expenseOf(a, 3200);
    expect((await b.agent.delete(`/api/v1/shared/expenses/${expense.id}`).set("Origin", ORIGIN).send()).status).toBe(403);
    expect((await c.agent.delete(`/api/v1/shared/expenses/${expense.id}`).set("Origin", ORIGIN).send()).status).toBe(404);
    expect((await d.agent.delete(`/api/v1/shared/expenses/${expense.id}`).set("Origin", ORIGIN).send()).status).toBe(403);
    expect(await prisma.shopExpense.findUnique({ where: { id: expense.id } })).not.toBeNull();
  },

  "GET /shared/fixed-bills": async ({ a, b, c, d }) => {
    await billOf(a);
    expect((await b.agent.get("/api/v1/shared/fixed-bills")).body.data.map((x: { name: string }) => x.name)).toEqual(["Aluguel da Ana"]);
    expect((await c.agent.get("/api/v1/shared/fixed-bills")).body.data).toEqual([]);
    expect((await d.agent.get("/api/v1/shared/fixed-bills")).status).toBe(403);
  },

  "POST /shared/fixed-bills": async ({ c, d, shop1, shop2 }) => {
    const body = { name: "Aluguel", category: "RENT", amountCents: 150000, dueDay: 5 };
    expect((await c.agent.post("/api/v1/shared/fixed-bills").set("Origin", ORIGIN).send({ ...body, shopId: shop1.id })).status).toBe(422);
    expect((await c.agent.post("/api/v1/shared/fixed-bills").set("Origin", ORIGIN).send(body)).status).toBe(201);
    expect((await prisma.fixedBill.findMany()).map((x) => x.shopId)).toEqual([shop2.id]);
    expect((await d.agent.post("/api/v1/shared/fixed-bills").set("Origin", ORIGIN).send(body)).status).toBe(403);
  },

  "PATCH /shared/fixed-bills/:id": async ({ a, b, c, d }) => {
    const bill = await billOf(a);
    expect((await b.agent.patch(`/api/v1/shared/fixed-bills/${bill.id}`).set("Origin", ORIGIN).send({ amountCents: 1 })).status).toBe(403);
    expect((await c.agent.patch(`/api/v1/shared/fixed-bills/${bill.id}`).set("Origin", ORIGIN).send({ amountCents: 1 })).status).toBe(404);
    expect((await d.agent.patch(`/api/v1/shared/fixed-bills/${bill.id}`).set("Origin", ORIGIN).send({ amountCents: 1 })).status).toBe(403);
    expect((await prisma.fixedBill.findUnique({ where: { id: bill.id } }))?.amountCents).toBe(150000);
  },

  "DELETE /shared/fixed-bills/:id": async ({ a, b, c, d }) => {
    const bill = await billOf(a);
    expect((await b.agent.delete(`/api/v1/shared/fixed-bills/${bill.id}`).set("Origin", ORIGIN).send()).status).toBe(403);
    expect((await c.agent.delete(`/api/v1/shared/fixed-bills/${bill.id}`).set("Origin", ORIGIN).send()).status).toBe(404);
    expect((await d.agent.delete(`/api/v1/shared/fixed-bills/${bill.id}`).set("Origin", ORIGIN).send()).status).toBe(403);
    expect(await prisma.fixedBill.findUnique({ where: { id: bill.id } })).not.toBeNull();
  },

  "POST /shared/fixed-bills/:id/pay": async ({ a, b, c, d }) => {
    const bill = await billOf(a);
    expect((await c.agent.post(`/api/v1/shared/fixed-bills/${bill.id}/pay`).set("Origin", ORIGIN).send({})).status).toBe(404);
    expect((await d.agent.post(`/api/v1/shared/fixed-bills/${bill.id}/pay`).set("Origin", ORIGIN).send({})).status).toBe(403);
    expect(await prisma.shopExpense.count()).toBe(0);
    // Any partner pays a bill of the shop (B pays the rent A registered): it is B's payment.
    expect((await b.agent.post(`/api/v1/shared/fixed-bills/${bill.id}/pay`).set("Origin", ORIGIN).send({})).status).toBe(201);
    expect((await prisma.shopExpense.findFirst())?.paidById).toBe(b.user.id);
  },

  "POST /shared/fixed-bills/:id/skip": async ({ a, b, c, d }) => {
    const bill = await billOf(a);
    const month = shopMonth();
    expect((await c.agent.post(`/api/v1/shared/fixed-bills/${bill.id}/skip`).set("Origin", ORIGIN).send({ month })).status).toBe(404);
    expect((await d.agent.post(`/api/v1/shared/fixed-bills/${bill.id}/skip`).set("Origin", ORIGIN).send({ month })).status).toBe(403);
    expect(await prisma.fixedBillSkip.count()).toBe(0);
    // Any partner marks it (like paying).
    expect((await b.agent.post(`/api/v1/shared/fixed-bills/${bill.id}/skip`).set("Origin", ORIGIN).send({ month })).status).toBe(200);
  },

  "POST /shared/fixed-bills/:id/unskip": async ({ a, b, c, d }) => {
    const bill = await billOf(a);
    const month = shopMonth();
    expect((await a.agent.post(`/api/v1/shared/fixed-bills/${bill.id}/skip`).set("Origin", ORIGIN).send({ month })).status).toBe(200);
    expect((await b.agent.post(`/api/v1/shared/fixed-bills/${bill.id}/unskip`).set("Origin", ORIGIN).send({ month })).status).toBe(403);
    expect((await c.agent.post(`/api/v1/shared/fixed-bills/${bill.id}/unskip`).set("Origin", ORIGIN).send({ month })).status).toBe(404);
    expect((await d.agent.post(`/api/v1/shared/fixed-bills/${bill.id}/unskip`).set("Origin", ORIGIN).send({ month })).status).toBe(403);
    expect(await prisma.fixedBillSkip.count()).toBe(1);
  },

  "POST /shared/settlements": async ({ a, b, c, d, shop1 }) => {
    const body = { partnerId: a.user.id, direction: "PAID", amountCents: 1000, paymentMethod: "PIX" };
    // C cannot settle with someone of another shop; D has no shop.
    expect((await c.agent.post("/api/v1/shared/settlements").set("Origin", ORIGIN).send(body)).status).toBe(422);
    expect((await d.agent.post("/api/v1/shared/settlements").set("Origin", ORIGIN).send(body)).status).toBe(403);
    expect((await b.agent.post("/api/v1/shared/settlements").set("Origin", ORIGIN).send({ ...body, shopId: shop1.id })).status).toBe(422);
    expect((await b.agent.post("/api/v1/shared/settlements").set("Origin", ORIGIN).send(body)).status).toBe(201);
    expect((await prisma.settlement.findMany()).map((s) => [s.fromUserId, s.toUserId, s.shopId])).toEqual([[b.user.id, a.user.id, shop1.id]]);
  },

  "DELETE /shared/settlements/:id": async ({ a, b, c, d }) => {
    const res = await b.agent.post("/api/v1/shared/settlements").set("Origin", ORIGIN).send({ partnerId: a.user.id, direction: "PAID", amountCents: 1000, paymentMethod: "PIX" });
    const id = res.body.data.id;
    expect((await a.agent.delete(`/api/v1/shared/settlements/${id}`).set("Origin", ORIGIN).send()).status).toBe(403);
    expect((await c.agent.delete(`/api/v1/shared/settlements/${id}`).set("Origin", ORIGIN).send()).status).toBe(404);
    expect((await d.agent.delete(`/api/v1/shared/settlements/${id}`).set("Origin", ORIGIN).send()).status).toBe(403);
    expect(await prisma.settlement.count()).toBe(1);
  },
};

/** A shared expense paid by the member, created through the API. */
async function expenseOf(member: TestUser, amountCents: number): Promise<{ id: string }> {
  const res = await member.agent.post("/api/v1/shared/expenses").set("Origin", ORIGIN).send({ description: "Lâminas da Ana", category: "BLADES", amountCents });
  expect(res.status).toBe(201);
  return res.body.data;
}

/** This month in the shops' time zone (the default one), "YYYY-MM". */
function shopMonth(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
}

/** A fixed bill registered by the member. */
async function billOf(member: TestUser): Promise<{ id: string }> {
  const res = await member.agent.post("/api/v1/shared/fixed-bills").set("Origin", ORIGIN).send({ name: "Aluguel da Ana", category: "RENT", amountCents: 150000, dueDay: 5 });
  expect(res.status).toBe(201);
  return res.body.data;
}

/** A service of the member's shop, created through the API. */
async function serviceOf(member: TestUser, name: string, priceCents = 3000): Promise<{ id: string; name: string }> {
  const res = await member.agent.post("/api/v1/services").set("Origin", ORIGIN).send({ name, priceCents });
  expect(res.status).toBe(201);
  return res.body.data;
}

/** An appointment of the member (with a client), created through the API. */
async function appointmentOf(member: TestUser): Promise<{ id: string; items: { serviceId: string }[] }> {
  const service = await serviceOf(member, "Corte da Ana");
  const res = await member.agent.post("/api/v1/appointments").set("Origin", ORIGIN).send({ items: [{ serviceId: service.id }], paymentMethod: "PIX", clientName: "João da Ana" });
  expect(res.status).toBe(201);
  return res.body.data;
}

/** A debt written in the member's Livro da Pimenta (R$ 30,00, client "Fiado da Ana"). */
async function fiadoOf(member: TestUser): Promise<{ clientId: string; entryId: string }> {
  const res = await member.agent.post("/api/v1/pimenta/entries").set("Origin", ORIGIN).send({ clientName: "Fiado da Ana", amountCents: 3000, note: "Pomada" });
  expect(res.status).toBe(201);
  const entry = res.body.data.moves.find((m: { kind: string }) => m.kind === "entry");
  return { clientId: res.body.data.client.id, entryId: entry.id };
}

/** An individual action of A, written directly (individual tables come in stage 2). */
function individualActionOf(member: TestUser, shop: Shop) {
  return prisma.historyAction.create({
    data: { scope: "INDIVIDUAL", userId: member.user.id, shopId: shop.id, authorName: member.credentials.name, summary: "Atendimento da Ana", changes: [] },
  });
}

/** B cannot undo (or even find) A's individual action; C and D cannot reach shop 1's actions. */
async function undoCase({ a, b, c, d, shop1 }: Fixture, path: "undo" | "undo-from"): Promise<void> {
  const mine = await individualActionOf(a, shop1);
  const shopAction = String((await a.agent.patch("/api/v1/shop").set("Origin", ORIGIN).send({ name: "Crias" })).headers["x-history-action"]);
  const post = (member: TestUser, id: string) => member.agent.post(`/api/v1/history/${id}/${path}`).set("Origin", ORIGIN).send();
  expect((await post(b, mine.id)).status).toBe(404);
  expect((await post(c, mine.id)).status).toBe(404);
  expect((await post(c, shopAction)).status).toBe(404);
  expect((await post(d, shopAction)).status).toBe(403);
  expect((await prisma.historyAction.findUnique({ where: { id: mine.id } }))?.undoneAt).toBeNull();
  expect((await prisma.shop.findUnique({ where: { id: shop1.id } }))?.name).toBe("Crias");
}
