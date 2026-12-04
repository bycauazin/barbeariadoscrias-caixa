import type { Shop } from "@prisma/client";
import request from "supertest";
import { createApp } from "../../src/app.ts";
import { prisma } from "../../src/database/prisma.ts";
import UserService from "../../src/services/UserService.ts";

export const ORIGIN = "http://localhost:5175";
export const app = createApp();

/** Removes every row from the test database (keeps the schema). */
export async function resetDatabase(): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

let counter = 0;

/**
 * Creates a user and returns a supertest agent already logged in (cookie kept
 * between requests). All mutating calls send the allowed Origin header.
 */
export type TestUser = Awaited<ReturnType<typeof createLoggedInUser>>;

export async function createLoggedInUser(overrides: { email?: string; name?: string; password?: string } = {}) {
  counter += 1;
  const credentials = {
    email: overrides.email ?? `user${counter}-${Date.now()}@example.com`,
    name: overrides.name ?? `User ${counter}`,
    password: overrides.password ?? "senha-super-segura-123",
  };
  const user = await UserService.create(credentials);
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").set("Origin", ORIGIN).send(credentials);
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { user, agent, credentials };
}

/** A shop with the given (already created) users as active partners. */
export async function createShop({ name = "Barbearia de Teste", city = "São Paulo" } = {}, members: { user: { id: string } }[] = []): Promise<Shop> {
  const shop = await prisma.shop.create({ data: { name, city } });
  for (const member of members) await prisma.shopMember.create({ data: { shopId: shop.id, userId: member.user.id } });
  return shop;
}

/**
 * The isolation fixture used by every stage: A and B are partners of shop 1,
 * C is alone in shop 2, and D is signed in without any shop.
 */
export async function twoPartnersAndStranger() {
  const a = await createLoggedInUser({ name: "Ana Sócia" });
  const b = await createLoggedInUser({ name: "Bruno Sócio" });
  const c = await createLoggedInUser({ name: "Carla Outra" });
  const d = await createLoggedInUser({ name: "Davi Sem Barbearia" });
  const shop1 = await createShop({ name: "Barbearia Um" }, [a, b]);
  const shop2 = await createShop({ name: "Barbearia Dois", city: "Rio de Janeiro" }, [c]);
  return { a, b, c, d, shop1, shop2 };
}

/** Raw token from the invite URL returned by POST /shop/invite. */
export const inviteTokenOf = (url: string): string => {
  const token = new URL(url).hash.match(/token=([A-Za-z0-9_-]{43})/)?.[1];
  if (!token) throw new Error(`No invite token in ${url}`);
  return token;
};
