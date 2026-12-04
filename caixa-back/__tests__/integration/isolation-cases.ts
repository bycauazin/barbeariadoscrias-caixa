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

  "POST /services/suggested": async ({ a, c, d, shop1 }) => {
    await serviceOf(a, "Corte Um");
    expect((await c.agent.post("/api/v1/services/suggested").set("Origin", ORIGIN).send()).status).toBe(201);
    expect(await prisma.service.count({ where: { shopId: shop1.id } })).toBe(1);
    expect((await d.agent.post("/api/v1/services/suggested").set("Origin", ORIGIN).send()).status).toBe(403);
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
};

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
