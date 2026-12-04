import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.ts";
import { withTransaction } from "../../src/database/transaction.ts";
import MailService from "../../src/services/mail/MailService.ts";
import AuthTokenService from "../../src/services/security/AuthTokenService.ts";
import ShopService from "../../src/services/ShopService.ts";
import { inviteDigest } from "../../src/services/security/secrets.ts";
import { SHOP_MAX_MEMBERS } from "../../src/shared/constants.ts";
import { ORIGIN, app, createLoggedInUser, createShop, inviteTokenOf, resetDatabase, twoPartnersAndStranger, type TestUser } from "./helpers.ts";

beforeEach(async () => {
  await resetDatabase();
  MailService.outbox.length = 0;
});
afterAll(() => prisma.$disconnect());

const post = (path: string, body?: object) => request(app).post(`/api/v1${path}`).set("Origin", ORIGIN).send(body);
const newInvite = async (member: TestUser) => {
  const res = await member.agent.post("/api/v1/shop/invite").set("Origin", ORIGIN).send();
  expect(res.status).toBe(201);
  return { ...res.body.data, token: inviteTokenOf(res.body.data.url) };
};
const tokenFromMail = (to: string) => MailService.outbox.findLast((m) => m.to === to)?.text.match(/#token=([A-Za-z0-9_-]{43})/)?.[1];

describe("the shop", () => {
  it("shows the shop and its partners by name only, marking who I am", async () => {
    const { a, shop1 } = await twoPartnersAndStranger();
    const res = await a.agent.get("/api/v1/shop");
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      id: shop1.id,
      name: "Barbearia Um",
      city: "São Paulo",
      timezone: "America/Sao_Paulo",
      maxMembers: SHOP_MAX_MEMBERS,
      members: [
        { id: a.user.id, name: "Ana Sócia", joinedAt: expect.any(String), isMe: true },
        { id: expect.any(String), name: "Bruno Sócio", joinedAt: expect.any(String), isMe: false },
      ],
      invite: null,
    });
    // No e-mail or anything else of the other partner.
    expect(JSON.stringify(res.body)).not.toContain("@example.com");
  });

  it("any partner renames the shop; it goes to the shop's history", async () => {
    const { a, b } = await twoPartnersAndStranger();
    const res = await b.agent.patch("/api/v1/shop").set("Origin", ORIGIN).send({ name: "Barbearia dos Crias", city: "Osasco" });
    expect(res.status).toBe(200);
    expect(res.headers["x-history-action"]).toMatch(/^[0-9a-f-]{36}$/);
    expect((await a.agent.get("/api/v1/shop")).body.data).toMatchObject({ name: "Barbearia dos Crias", city: "Osasco" });
    expect((await b.agent.patch("/api/v1/shop").set("Origin", ORIGIN).send({ name: "x" })).status).toBe(422);
  });

  it("a user without a shop gets NO_SHOP on every partner route", async () => {
    const { d } = await twoPartnersAndStranger();
    for (const res of [await d.agent.get("/api/v1/shop"), await d.agent.patch("/api/v1/shop").set("Origin", ORIGIN).send({ name: "Minha" }), await d.agent.get("/api/v1/history")]) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("NO_SHOP");
    }
  });
});

describe("inviting a partner", () => {
  it("creates a 7-day single-use link stored only as HMAC; a new link replaces the old one", async () => {
    const { a, b } = await twoPartnersAndStranger();
    const first = await newInvite(a);
    expect(first.url).toMatch(/^http:\/\/localhost:5175\/convite#token=/);
    const days = (new Date(first.expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThanOrEqual(7);
    const rows = await prisma.shopInvite.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(inviteDigest(first.token));
    expect(JSON.stringify(rows)).not.toContain(first.token);

    // Both partners see that a link is open (not the link itself).
    const seen = (await b.agent.get("/api/v1/shop")).body.data.invite;
    expect(seen).toEqual({ expiresAt: first.expiresAt, createdAt: expect.any(String), createdByName: "Ana Sócia" });
    expect(JSON.stringify(seen)).not.toContain(first.token);

    const second = await newInvite(b);
    expect((await post("/invites/preview", { token: first.token })).body.code).toBe("INVALID_INVITE");
    expect((await post("/invites/preview", { token: second.token })).body.data).toEqual({ shopName: "Barbearia Um", shopCity: "São Paulo" });
    expect(await prisma.auditLog.count({ where: { action: "shop.invite_created" } })).toBe(2);
  });

  it("cancelling the invite makes the link stop working", async () => {
    const { a, b } = await twoPartnersAndStranger();
    const { token } = await newInvite(a);
    expect((await b.agent.delete("/api/v1/shop/invite").set("Origin", ORIGIN).send()).status).toBe(204);
    expect((await post("/invites/preview", { token })).status).toBe(400);
    expect((await a.agent.get("/api/v1/shop")).body.data.invite).toBeNull();
  });

  it("refuses unknown, malformed and expired invites with the same answer", async () => {
    const { a } = await twoPartnersAndStranger();
    const { token } = await newInvite(a);
    await prisma.shopInvite.updateMany({ data: { expiresAt: new Date(Date.now() - 1000), createdAt: new Date(Date.now() - 2000) } });
    const answers = [await post("/invites/preview", { token }), await post("/invites/preview", { token: "A".repeat(43) })];
    for (const res of answers) expect(res.body).toMatchObject({ code: "INVALID_INVITE" });
    expect((await post("/invites/preview", { token: "curto" })).status).toBe(422);
  });

  it("a new person signs up with the invite: no admin approval, joins when the e-mail is confirmed, and the partners are told", async () => {
    const { a, b, shop1 } = await twoPartnersAndStranger();
    const { token } = await newInvite(a);
    const person = { name: "Caio Novo", email: "caio@example.com", password: "senha-super-segura-123" };

    expect((await post("/auth/register", { ...person, inviteToken: token, shopName: "Outra" })).status).toBe(422);
    expect((await post("/auth/register", { ...person, inviteToken: token })).status).toBe(202);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: person.email } });
    expect(user.approvedAt).not.toBeNull();
    expect(user.pendingShopName).toBeNull();
    // Reserved, but not a partner until the e-mail is confirmed.
    expect(await prisma.shopMember.count({ where: { userId: user.id } })).toBe(0);
    expect((await a.agent.get("/api/v1/shop")).body.data.members).toHaveLength(2);
    // The link worked once.
    expect((await post("/invites/preview", { token })).status).toBe(400);

    const verified = await post("/auth/verify-email", { token: tokenFromMail(person.email) });
    expect(verified.body.data).toEqual({ pendingApproval: false });
    const login = await post("/auth/login", { email: person.email, password: person.password });
    expect(login.status).toBe(200);
    expect(login.body.data.user.shop).toMatchObject({ id: shop1.id, name: "Barbearia Um" });
    expect(MailService.outbox.filter((m) => /Caio Novo entrou na Barbearia Um/.test(m.subject)).map((m) => m.to).sort()).toEqual([a.credentials.email, b.credentials.email].sort());
  });

  it("an invite sign-up that resets the password instead of confirming also joins the shop", async () => {
    const { a, shop1 } = await twoPartnersAndStranger();
    const { token } = await newInvite(a);
    const person = { name: "Lia", email: "lia@example.com", password: "senha-super-segura-123" };
    await post("/auth/register", { ...person, inviteToken: token });
    await post("/auth/forgot-password", { email: person.email });
    const reset = await post("/auth/reset-password", { token: tokenFromMail(person.email), password: "outra-senha-forte-456" });
    expect(reset.status).toBe(204);
    const login = await post("/auth/login", { email: person.email, password: "outra-senha-forte-456" });
    expect(login.body.data.user.shop).toMatchObject({ id: shop1.id });
  });

  it("an invite cannot be used twice, even by two sign-ups at once", async () => {
    const { a } = await twoPartnersAndStranger();
    const { token } = await newInvite(a);
    const sign = (n: number) => post("/auth/register", { name: `P${n}`, email: `p${n}@example.com`, password: "senha-super-segura-123", inviteToken: token });
    const results = await Promise.all([sign(1), sign(2), sign(3)]);
    expect(results.filter((r) => r.status === 202)).toHaveLength(1);
    expect(await prisma.user.count({ where: { email: { startsWith: "p" } } })).toBe(1);
  });

  it("a signed-in user without a shop joins with the link; someone already in a shop cannot", async () => {
    const { a, c, d, shop1 } = await twoPartnersAndStranger();
    const { token } = await newInvite(a);

    const fromC = await c.agent.post("/api/v1/shop/join").set("Origin", ORIGIN).send({ token });
    expect(fromC.status).toBe(409);
    // The refused attempt did not use up the link.
    const joined = await d.agent.post("/api/v1/shop/join").set("Origin", ORIGIN).send({ token });
    expect(joined.status).toBe(200);
    expect(joined.body.data.shop).toEqual({ id: shop1.id, name: "Barbearia Um", city: "São Paulo" });
    expect((await d.agent.get("/api/v1/shop")).body.data.members.map((m: { name: string }) => m.name)).toContain("Davi Sem Barbearia");
    expect(await prisma.auditLog.count({ where: { action: "shop.member_joined", shopId: shop1.id } })).toBe(1);
  });

  it(`stops at ${SHOP_MAX_MEMBERS} partners`, async () => {
    const members: TestUser[] = [];
    for (let i = 0; i < SHOP_MAX_MEMBERS; i++) members.push(await createLoggedInUser());
    await createShop({}, members);
    const [first] = members;
    if (!first) throw new Error("No partners were created.");
    expect((await first.agent.post("/api/v1/shop/invite").set("Origin", ORIGIN).send()).status).toBe(409);
  });

  it("one shop per user: the database refuses a second active membership", async () => {
    const { a, shop2 } = await twoPartnersAndStranger();
    await expect(prisma.shopMember.create({ data: { shopId: shop2.id, userId: a.user.id } })).rejects.toMatchObject({ code: "P2002" });
  });

  it("an invite already turned into a membership never brings back a partner who left", async () => {
    const { a, shop1 } = await twoPartnersAndStranger();
    const { token } = await newInvite(a);
    const person = { name: "Rui", email: "rui@example.com", password: "senha-super-segura-123" };
    await post("/auth/register", { ...person, inviteToken: token });
    await post("/auth/verify-email", { token: tokenFromMail(person.email) });
    const user = await prisma.user.findUniqueOrThrow({ where: { email: person.email } });
    expect(await prisma.shopMember.count({ where: { userId: user.id, shopId: shop1.id, leftAt: null } })).toBe(1);

    // Left the shop (stage 4), then opens a new confirmation link: stays out.
    await prisma.shopMember.updateMany({ where: { userId: user.id }, data: { leftAt: new Date() } });
    const again = await AuthTokenService.issue(user.id, "EMAIL_VERIFY", 60);
    expect((await post("/auth/verify-email", { token: again })).status).toBe(200);
    expect(await withTransaction((tx) => ShopService.joinClaimed(user.id, { tx }))).toBeNull();
    expect(await prisma.shopMember.count({ where: { userId: user.id, leftAt: null } })).toBe(0);
  });
});
