import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../src/database/prisma.ts";
import MailService from "../../src/services/mail/MailService.ts";
import UserService from "../../src/services/UserService.ts";
import { ORIGIN, app, createLoggedInUser, createShop, resetDatabase } from "./helpers.ts";

// This file runs with the public sign-up closed (SIGNUP_ENABLED=false), as in production.
vi.mock("../../src/config/env.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../src/config/env.ts")>();
  return { ...original, env: Object.freeze({ ...original.env, SIGNUP_ENABLED: false }) };
});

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

const tokenIn = (text: string | undefined) => text?.match(/#token=([A-Za-z0-9_-]{43})/)?.[1] ?? "";
const signupBody = { name: "Marcos", email: "marcos@example.com", password: "senha-super-segura-123", shopName: "Barbearia do Marcos", shopCity: "Recife" };

describe("cadastro fechado: só pelo link", () => {
  it("a link opens a shop of one's own with the sign-up closed, without approval, once", async () => {
    const { agent } = await signedInAdmin();
    const made = await agent.post("/api/v1/admin/signup-invites").set("Origin", ORIGIN).send({ label: "Marcos" });
    expect(made.status).toBe(201);
    expect(made.body.data.url).toMatch(/\/cadastro#token=/);
    const token = tokenIn(made.body.data.url);
    const anon = request(app);
    // Without the link, the sign-up is closed.
    expect((await anon.post("/api/v1/auth/register").set("Origin", ORIGIN).send(signupBody)).status).toBe(403);
    expect((await anon.post("/api/v1/auth/signup-invite/preview").set("Origin", ORIGIN).send({ token })).status).toBe(200);
    expect((await anon.post("/api/v1/auth/register").set("Origin", ORIGIN).send({ ...signupBody, signupToken: token })).status).toBe(202);
    // Used: a second sign-up with it fails.
    const again = await anon.post("/api/v1/auth/register").set("Origin", ORIGIN).send({ ...signupBody, email: "outro@example.com", signupToken: token });
    expect(again.body.code).toBe("INVALID_INVITE");
    expect((await anon.post("/api/v1/auth/signup-invite/preview").set("Origin", ORIGIN).send({ token })).body.code).toBe("INVALID_INVITE");
    // Confirming the e-mail creates the shop; no approval e-mail to the admin.
    const confirm = tokenIn(MailService.outbox.findLast((m) => m.to === "marcos@example.com")?.text);
    expect((await anon.post("/api/v1/auth/verify-email").set("Origin", ORIGIN).send({ token: confirm })).body.data).toEqual({ pendingApproval: false });
    expect(MailService.outbox.some((m) => m.to === "admin@example.com")).toBe(false);
    const marcos = await prisma.user.findUniqueOrThrow({ where: { email: "marcos@example.com" }, include: { memberships: { include: { shop: true } } } });
    expect(marcos.approvedAt).not.toBeNull();
    expect(marcos.memberships[0]?.shop).toMatchObject({ name: "Barbearia do Marcos", city: "Recife" });
    expect(await prisma.service.count({ where: { shopId: marcos.memberships[0]?.shopId } })).toBe(0); // starts empty
    const list = (await agent.get("/api/v1/admin/signup-invites")).body.data;
    expect(list[0]).toMatchObject({ label: "Marcos", status: "USED", usedBy: { name: "Marcos", email: "marcos@example.com" } });
  });


  it("a link used with a mistyped e-mail can be cancelled (the unconfirmed account goes); a confirmed one cannot", async () => {
    const { agent } = await signedInAdmin();
    const anon = request(app);
    const wrong = tokenIn((await agent.post("/api/v1/admin/signup-invites").set("Origin", ORIGIN).send({ label: "Marcos" })).body.data.url);
    const typo = { ...signupBody, email: "marcos@exmaple.com", signupToken: wrong };
    expect((await anon.post("/api/v1/auth/register").set("Origin", ORIGIN).send(typo)).status).toBe(202);
    let [link] = (await agent.get("/api/v1/admin/signup-invites")).body.data;
    expect(link).toMatchObject({ status: "USED", cancellable: true, usedBy: { email: "marcos@exmaple.com", emailVerified: false } });
    expect((await agent.delete(`/api/v1/admin/signup-invites/${link.id}`).set("Origin", ORIGIN)).status).toBe(204);
    expect(await prisma.user.count({ where: { email: "marcos@exmaple.com" } })).toBe(0);
    expect((await agent.get("/api/v1/admin/signup-invites")).body.data).toHaveLength(0);

    // A new link, the right e-mail, confirmed: now it is a real account and stays.
    const right = tokenIn((await agent.post("/api/v1/admin/signup-invites").set("Origin", ORIGIN).send({ label: "Marcos" })).body.data.url);
    expect((await anon.post("/api/v1/auth/register").set("Origin", ORIGIN).send({ ...signupBody, signupToken: right })).status).toBe(202);
    const confirm = tokenIn(MailService.outbox.findLast((m) => m.to === "marcos@example.com")?.text);
    expect((await anon.post("/api/v1/auth/verify-email").set("Origin", ORIGIN).send({ token: confirm })).status).toBe(200);
    [link] = (await agent.get("/api/v1/admin/signup-invites")).body.data;
    expect(link).toMatchObject({ status: "USED", cancellable: false, usedBy: { emailVerified: true } });
    expect((await agent.delete(`/api/v1/admin/signup-invites/${link.id}`).set("Origin", ORIGIN)).status).toBe(409);
    expect(await prisma.user.count({ where: { email: "marcos@example.com" } })).toBe(1);
  });

  it("a partner's invite also works with the sign-up closed", async () => {
    const ana = await createLoggedInUser({ name: "Ana" });
    await createShop({ name: "Barbearia da Ana" }, [ana]);
    const url = (await ana.agent.post("/api/v1/shop/invite").set("Origin", ORIGIN).send()).body.data.url;
    const res = await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", ORIGIN)
      .send({ name: "Bia", email: "bia@example.com", password: "senha-super-segura-123", inviteToken: tokenIn(url) });
    expect(res.status).toBe(202);
  });
});
