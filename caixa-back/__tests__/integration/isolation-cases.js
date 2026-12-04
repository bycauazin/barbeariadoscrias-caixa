import { expect } from "vitest";
import { prisma } from "../../src/database/prisma.js";
import { ORIGIN, inviteTokenOf } from "./helpers.js";

/**
 * One isolation case per "shop" and "individual" route (see route-access.js).
 * Each runs on the fixture `twoPartnersAndStranger()`:
 *   A and B partners of shop 1, C alone in shop 2, D signed in without a shop.
 * It must prove that C (another shop) and D (no shop) reach nothing of shop 1,
 * and, for individual routes, that B gets 404 or an empty list on A's data.
 */
export const ISOLATION_CASES = {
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
    expect((await prisma.shop.findUnique({ where: { id: shop1.id } })).name).toBe("Barbearia Um");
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
    expect((await b.agent.get("/api/v1/history?scope=shop")).body.data.map((h) => h.summary)).toEqual(["Mudou o nome da barbearia de “Barbearia Um” para “Crias”"]);
    // C and D: nothing at all.
    for (const scope of ["me", "shop"]) expect((await c.agent.get(`/api/v1/history?scope=${scope}`)).body.data).toEqual([]);
    expect((await d.agent.get("/api/v1/history")).status).toBe(403);
  },

  "POST /history/:id/undo": async (ctx) => undoCase(ctx, "undo"),
  "POST /history/:id/undo-from": async (ctx) => undoCase(ctx, "undo-from"),
};

/** An individual action of A, written directly (individual tables come in stage 2). */
function individualActionOf(member, shop) {
  return prisma.historyAction.create({
    data: { scope: "INDIVIDUAL", userId: member.user.id, shopId: shop.id, authorName: member.credentials.name, summary: "Atendimento da Ana", changes: [] },
  });
}

/** B cannot undo (or even find) A's individual action; C and D cannot reach shop 1's actions. */
async function undoCase({ a, b, c, d, shop1 }, path) {
  const mine = await individualActionOf(a, shop1);
  const shopAction = (await a.agent.patch("/api/v1/shop").set("Origin", ORIGIN).send({ name: "Crias" })).headers["x-history-action"];
  const post = (member, id) => member.agent.post(`/api/v1/history/${id}/${path}`).set("Origin", ORIGIN).send();
  expect((await post(b, mine.id)).status).toBe(404);
  expect((await post(c, mine.id)).status).toBe(404);
  expect((await post(c, shopAction)).status).toBe(404);
  expect((await post(d, shopAction)).status).toBe(403);
  expect((await prisma.historyAction.findUnique({ where: { id: mine.id } })).undoneAt).toBeNull();
  expect((await prisma.shop.findUnique({ where: { id: shop1.id } })).name).toBe("Crias");
}
