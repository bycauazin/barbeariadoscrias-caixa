import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.ts";
import MailService from "../../src/services/mail/MailService.ts";
import UserService from "../../src/services/UserService.ts";
import { ORIGIN, app, createLoggedInUser, createShop, resetDatabase } from "./helpers.ts";

beforeEach(async () => {
  await resetDatabase();
  MailService.outbox.length = 0;
});
afterAll(() => prisma.$disconnect());

async function signedInAdmin() {
  const credentials = { email: "admin@example.com", name: "Admin", password: "senha-super-segura-123" };
  const user = await UserService.create({ ...credentials, role: "ADMIN" });
  const agent = request.agent(app);
  expect((await agent.post("/api/v1/auth/login").set("Origin", ORIGIN).send(credentials)).status).toBe(200);
  return { agent, user };
}

const waiting = (email = "ana@example.com") =>
  UserService.create({ email, name: "Ana", password: "senha-super-segura-123", approved: false, pendingShop: { name: "Barbearia da Ana", city: "Santos" } });

describe("admin: users", () => {
  it("lists real accounts with the ones waiting for approval first, without secrets", async () => {
    const { agent } = await signedInAdmin();
    await createLoggedInUser({ email: "bia@example.com" });
    await waiting();
    const res = await agent.get("/api/v1/admin/users");
    expect(res.status).toBe(200);
    expect(res.body.data[0]).toMatchObject({ email: "ana@example.com", approvedAt: null, pendingShop: { name: "Barbearia da Ana", city: "Santos" }, shop: null });
    expect(res.body.data.map((u: { email: string }) => u.email).sort()).toEqual(["admin@example.com", "ana@example.com", "bia@example.com"]);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2|twoFactorSecret/);
  });

  it("approves a waiting account, which can then sign in and gets an e-mail", async () => {
    const { agent } = await signedInAdmin();
    const ana = await waiting();
    const login = () => request(app).post("/api/v1/auth/login").set("Origin", ORIGIN).send({ email: ana.email, password: "senha-super-segura-123" });
    expect((await login()).body.code).toBe("ACCOUNT_PENDING");

    expect((await agent.post(`/api/v1/admin/users/${ana.id}/approve`).set("Origin", ORIGIN).send()).status).toBe(204);
    expect(MailService.outbox.some((m) => m.to === ana.email && /liberada/.test(m.subject))).toBe(true);
    const signedIn = await login();
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.data.user.shop).toMatchObject({ name: "Barbearia da Ana", city: "Santos" });
    expect(await prisma.shopMember.count({ where: { userId: ana.id, leftAt: null } })).toBe(1);
    // Twice: already approved.
    expect((await agent.post(`/api/v1/admin/users/${ana.id}/approve`).set("Origin", ORIGIN).send()).status).toBe(409);
  });

  it("deletes another account with everything in it, never itself or another admin", async () => {
    const { agent, user: admin } = await signedInAdmin();
    const ana = await waiting();
    const other = await UserService.create({ email: "chefe@example.com", name: "Chefe", password: "senha-super-segura-123", role: "ADMIN" });

    expect((await agent.delete(`/api/v1/admin/users/${ana.id}`).set("Origin", ORIGIN).send()).status).toBe(204);
    expect(await prisma.user.findUnique({ where: { id: ana.id } })).toBeNull();

    expect((await agent.delete(`/api/v1/admin/users/${admin.id}`).set("Origin", ORIGIN).send()).status).toBe(409);
    expect((await agent.delete(`/api/v1/admin/users/${other.id}`).set("Origin", ORIGIN).send()).status).toBe(409);
  });

  it("lists shops with their partners' names, and never an amount", async () => {
    const { agent } = await signedInAdmin();
    const bia = await createLoggedInUser({ email: "bia@example.com", name: "Bia" });
    const caio = await createLoggedInUser({ email: "caio@example.com", name: "Caio" });
    await createShop({ name: "Barbearia dos Crias", city: "São Paulo" }, [bia, caio]);
    const res = await agent.get("/api/v1/admin/shops");
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        id: expect.any(String),
        name: "Barbearia dos Crias",
        city: "São Paulo",
        createdAt: expect.any(String),
        members: [expect.objectContaining({ name: "Bia", email: "bia@example.com" }), expect.objectContaining({ name: "Caio", email: "caio@example.com" })],
      },
    ]);
    expect(JSON.stringify(res.body)).not.toMatch(/cents|total|amount/i);
  });

  it("is hidden from regular users", async () => {
    const { agent } = await createLoggedInUser();
    const ana = await waiting();
    const statuses = [
      (await agent.get("/api/v1/admin/users")).status,
      (await agent.get("/api/v1/admin/shops")).status,
      (await agent.post(`/api/v1/admin/users/${ana.id}/approve`).set("Origin", ORIGIN).send()).status,
      (await agent.delete(`/api/v1/admin/users/${ana.id}`).set("Origin", ORIGIN).send()).status,
    ];
    expect(statuses).toEqual([404, 404, 404, 404]);
    expect((await prisma.user.findUnique({ where: { id: ana.id } }))?.approvedAt).toBeNull();
  });
});

/** Token from the last e-mail sent to `to`, or from a link de cadastro URL. */
const tokenIn = (text: string | undefined) => text?.match(/#token=([A-Za-z0-9_-]{43})/)?.[1] ?? "";
const signupBody = { name: "Marcos", email: "marcos@example.com", password: "senha-super-segura-123", shopName: "Barbearia do Marcos", shopCity: "Recife" };

describe("admin: links de cadastro", () => {
  it("a cancelled link stops working; only admins make links", async () => {
    const { agent } = await signedInAdmin();
    const token = tokenIn((await agent.post("/api/v1/admin/signup-invites").set("Origin", ORIGIN).send({})).body.data.url);
    const [link] = (await agent.get("/api/v1/admin/signup-invites")).body.data;
    expect(link).toMatchObject({ label: null, status: "OPEN" });
    expect((await agent.delete(`/api/v1/admin/signup-invites/${link.id}`).set("Origin", ORIGIN)).status).toBe(204);
    expect((await request(app).post("/api/v1/auth/register").set("Origin", ORIGIN).send({ ...signupBody, signupToken: token })).body.code).toBe("INVALID_INVITE");
    const someone = await createLoggedInUser();
    expect((await someone.agent.post("/api/v1/admin/signup-invites").set("Origin", ORIGIN).send({})).status).toBe(404);
  });
});
