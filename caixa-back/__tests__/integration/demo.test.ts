import { randomBytes } from "node:crypto";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.ts";
import { DEMO_MAX_PER_IP, isDemoEmail } from "../../src/shared/constants.ts";
import { inviteDigest } from "../../src/services/security/secrets.ts";
import UserService from "../../src/services/UserService.ts";
import { ORIGIN, app, createLoggedInUser, resetDatabase } from "./helpers.ts";

/** A supertest client: one request, or an agent that keeps the cookie. */
type TestAgent = Pick<ReturnType<typeof request.agent>, "post">;

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const openDemo = (agent: TestAgent) => agent.post("/api/v1/auth/demo").set("Origin", ORIGIN).send();
const demoCount = () => prisma.user.count({ where: { demoExpiresAt: { not: null } } });

describe("demonstration accounts", () => {
  it("opens from the login screen for anyone, as one partner of a fictional shop", { timeout: 60_000 }, async () => {
    expect((await request(app).get("/api/v1/auth/options")).body.data.demoEnabled).toBe(true);

    const agent = request.agent(app);
    const res = await openDemo(agent);
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ demo: true, role: "USER", name: "Rafael Lima", shop: { name: "Barbearia do Bairro" } });
    expect(isDemoEmail(res.body.data.user.email)).toBe(true);

    // Two fictional partners; the visitor is the first one.
    const shop = (await agent.get("/api/v1/shop")).body.data;
    expect(shop.members.map((m: { name: string; isMe: boolean }) => [m.name, m.isMe])).toEqual([
      ["Rafael Lima", true],
      ["Diego Souza", false],
    ]);

    // Weeks of fictional work: the services, and the visitor's own clients and appointments only.
    expect((await agent.get("/api/v1/services")).body.data.length).toBeGreaterThan(5);
    const visitorId = res.body.data.user.id;
    const own = await prisma.appointment.count({ where: { userId: visitorId } });
    const partners = await prisma.appointment.count({ where: { shopId: res.body.data.user.shop.id, userId: { not: visitorId } } });
    expect(own).toBeGreaterThan(30);
    expect(partners).toBeGreaterThan(30);
    const clients = (await agent.get("/api/v1/clients")).body.data as { name: string; note: string | null; number: number }[];
    const caios = clients.filter((client) => client.name === "Caio");
    expect(caios.map((client) => client.note).sort()).toEqual(["da rua 10", "do mercado da praça"]);
    expect(new Set(caios.map((client) => client.number)).size).toBe(2);
    expect(clients.filter((client) => !client.note)).toEqual([]);
    expect(clients.map((client) => client.name)).not.toContain("Leandro"); // the partner's client
    expect((await agent.get("/api/v1/history")).body.data).toEqual([]); // the demo's own data is nobody's action

    // Contas da barbearia: fixed bills, a balance between the two, and a mural; the settled expense stays frozen.
    const shared = (await agent.get("/api/v1/shared")).body.data;
    expect(shared.bills.map((b: { name: string }) => b.name)).toEqual(expect.arrayContaining(["Aluguel", "Internet", "Conta de luz"]));
    expect(shared.balance.myNetCents).toBe(-45675);
    const mural = (await agent.get("/api/v1/history?scope=bills")).body.data as { id: string; summary: string; canUndo: boolean }[];
    expect(mural.length).toBe(7);
    const blades = mural.find((m) => m.summary.startsWith("Lançou Lâminas"));
    expect((await agent.post(`/api/v1/history/${blades?.id}/undo`).set("Origin", ORIGIN)).status).toBe(409);
    const cleaning = mural.find((m) => m.summary.startsWith("Lançou Produtos de limpeza"));
    expect((await agent.post(`/api/v1/history/${cleaning?.id}/undo`).set("Origin", ORIGIN)).status).toBe(200);
  });

  it("gives each visitor their own copy, and leaving deletes it", { timeout: 90_000 }, async () => {
    const one = request.agent(app);
    const two = request.agent(app);
    const a = (await openDemo(one)).body.data.user;
    const b = (await openDemo(two)).body.data.user;
    expect(a.id).not.toBe(b.id);

    expect(a.shop.id).not.toBe(b.shop.id);

    // What one visitor types never shows up for the other.
    expect((await one.patch("/api/v1/shop").set("Origin", ORIGIN).send({ name: "Mexeram aqui" })).status).toBe(200);
    expect((await two.get("/api/v1/shop")).body.data.name).toBe("Barbearia do Bairro");

    expect((await one.post("/api/v1/auth/logout").set("Origin", ORIGIN).send()).status).toBe(204);
    expect(await prisma.user.findUnique({ where: { id: a.id } })).toBeNull();
    // The whole fictional shop goes, with its fictional partner and history.
    expect(await prisma.shop.findUnique({ where: { id: a.shop.id } })).toBeNull();
    expect(await prisma.historyAction.count({ where: { shopId: a.shop.id } })).toBe(0);
    expect(await demoCount()).toBe(2);
    expect((await two.get("/api/v1/auth/me")).status).toBe(200);
  });

  it("stops working when its time is up and is removed when the next demo opens", { timeout: 90_000 }, async () => {
    const agent = request.agent(app);
    const old = (await openDemo(agent)).body.data.user;
    await prisma.user.update({ where: { id: old.id }, data: { demoExpiresAt: new Date(Date.now() - 1000) } });
    expect((await agent.get("/api/v1/auth/me")).status).toBe(401);

    await openDemo(request.agent(app));
    expect(await prisma.user.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await prisma.shop.findUnique({ where: { id: old.shop.id } })).toBeNull();
    expect(await demoCount()).toBe(2); // the new visitor and their fictional partner
  });

  it("never deletes a real partner's shop as a demo", async () => {
    const real = await createLoggedInUser();
    const shop = await prisma.shop.create({ data: { name: "Real", city: "São Paulo" } });
    await prisma.shopMember.create({ data: { shopId: shop.id, userId: real.user.id } });
    await expect(UserService.deleteDemoShop(shop.id)).rejects.toThrow(/real partner/);
    expect(await prisma.shop.findUnique({ where: { id: shop.id } })).not.toBeNull();
  });

  it("signs out whoever was signed in on the device, without touching their account", { timeout: 60_000 }, async () => {
    const { agent, user } = await createLoggedInUser();
    expect((await openDemo(agent)).status).toBe(200);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.user.findUnique({ where: { id: user.id } })).not.toBeNull();
    expect((await agent.get("/api/v1/auth/me")).body.data.user.demo).toBe(true);
  });

  it("limits how many demos one address opens", { timeout: 120_000 }, async () => {
    for (let i = 0; i < DEMO_MAX_PER_IP; i++) expect((await openDemo(request.agent(app))).status).toBe(200);
    expect((await openDemo(request.agent(app))).status).toBe(429);
  });

  it("cannot be reached with a password and does not allow account settings", { timeout: 60_000 }, async () => {
    const agent = request.agent(app);
    const { email } = (await openDemo(agent)).body.data.user;
    const login = await request(app).post("/api/v1/auth/login").set("Origin", ORIGIN).send({ email, password: "qualquer-coisa-123" });
    expect(login.status).toBe(401);
    const reset = await request(app).post("/api/v1/auth/forgot-password").set("Origin", ORIGIN).send({ email });
    expect(reset.status).toBe(204);
    expect(await prisma.authToken.count()).toBe(0);

    const blocked = [
      agent.put("/api/v1/me/password").set("Origin", ORIGIN).send({ currentPassword: "x", newPassword: "nova-senha-forte-123" }),
      agent.put("/api/v1/me/email").set("Origin", ORIGIN).send({ currentPassword: "x", newEmail: "novo@example.com" }),
      agent.post("/api/v1/me/two-factor/setup").set("Origin", ORIGIN).send({ currentPassword: "x" }),
      agent.delete("/api/v1/me").set("Origin", ORIGIN).send({ currentPassword: "x" }),
      agent.get("/api/v1/admin/users"),
    ];
    const statuses = (await Promise.all(blocked)).map((r) => r.status);
    expect(statuses).toEqual([403, 403, 403, 403, 404]);
    // Using the app itself works.
    expect((await agent.get("/api/v1/shop")).status).toBe(200);
  });

  // An invite skips the admin's approval: a demo link would let anyone in, into a fictional shop.
  it("never makes a real invite, and an invite made in a demo does not work", { timeout: 60_000 }, async () => {
    const agent = request.agent(app);
    const visitor = (await openDemo(agent)).body.data.user;
    expect((await agent.post("/api/v1/shop/invite").set("Origin", ORIGIN).send()).status).toBe(403);
    expect(await prisma.shopInvite.count()).toBe(0);

    // One already in the database (made before this rule) is refused like an unknown one.
    const token = randomBytes(32).toString("base64url");
    await prisma.shopInvite.create({ data: { id: inviteDigest(token), shopId: visitor.shop.id, createdById: visitor.id, expiresAt: new Date(Date.now() + 86_400_000) } });
    const post = (path: string, body?: object) => request(app).post(`/api/v1${path}`).set("Origin", ORIGIN).send(body);
    expect((await post("/invites/preview", { token })).body.code).toBe("INVALID_INVITE");
    const person = { name: "Intruso", email: "intruso@example.com", password: "senha-super-segura-123" };
    expect((await post("/auth/register", { ...person, inviteToken: token })).body.code).toBe("INVALID_INVITE");
    expect(await prisma.user.findUnique({ where: { email: person.email } })).toBeNull();
    const signedIn = await createLoggedInUser();
    expect((await signedIn.agent.post("/api/v1/shop/join").set("Origin", ORIGIN).send({ token })).body.code).toBe("INVALID_INVITE");
    expect(await prisma.shopMember.count({ where: { userId: signedIn.user.id } })).toBe(0);
  });

  it("a demo shop that cannot be removed does not stop new demos from opening", { timeout: 90_000 }, async () => {
    const old = (await openDemo(request.agent(app))).body.data.user;
    const real = await createLoggedInUser();
    await prisma.shopMember.create({ data: { shopId: old.shop.id, userId: real.user.id } });
    await prisma.user.update({ where: { id: old.id }, data: { demoExpiresAt: new Date(Date.now() - 1000) } });

    expect((await openDemo(request.agent(app))).status).toBe(200);
    // The real account and the shop it is in are never deleted.
    expect(await prisma.user.findUnique({ where: { id: real.user.id } })).not.toBeNull();
    expect(await prisma.shop.findUnique({ where: { id: old.shop.id } })).not.toBeNull();
  });
});
