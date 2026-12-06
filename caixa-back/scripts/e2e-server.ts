/**
 * API for the browser tests (../e2e): the TEST database, emptied and seeded
 * with the isolation fixture, on port 3399. Never the development database.
 *
 *   npm run e2e:server      (started by Playwright itself; not with npm test at the same time)
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

config({ quiet: true });
const url = process.env.TEST_DATABASE_URL;
if (!url || url === process.env.DATABASE_URL) throw new Error("TEST_DATABASE_URL must be set and differ from DATABASE_URL.");
Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: url,
  PORT: "3399",
  APP_ORIGIN: "http://localhost:4176",
  MAIL_PROVIDER: "console",
  SIGNUP_ENABLED: "true",
});
delete process.env.AUTH_SECRET;
delete process.env.TELEGRAM_BOT_TOKEN;
delete process.env.ANTHROPIC_API_KEY;

const prismaCli = fileURLToPath(new URL("../node_modules/prisma/build/index.js", import.meta.url));
execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], { env: process.env, stdio: "pipe" });

const { prisma } = await import("../src/database/prisma.ts");
const { default: UserService } = await import("../src/services/UserService.ts");
const { createApp } = await import("../src/app.ts");

const tables = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
if (tables.length) await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables.map((t) => `"public"."${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);

export const PASSWORD = "senha-e2e-bem-segura-123";
const user = (email: string, name: string) => UserService.create({ email, name, password: PASSWORD });
const ana = await user("ana@e2e.test", "Ana Sócia");
const bruno = await user("bruno@e2e.test", "Bruno Sócio");
const carla = await user("carla@e2e.test", "Carla Outra");
// Platform admin (no shop): makes "links de cadastro" and loads price lists.
await UserService.create({ email: "admin@e2e.test", name: "Admin", password: PASSWORD, role: "ADMIN" });
const shop1 = await prisma.shop.create({ data: { name: "Barbearia Um", city: "São Paulo" } });
const shop2 = await prisma.shop.create({ data: { name: "Barbearia Dois", city: "Rio de Janeiro" } });
for (const [shopId, userId] of [
  [shop1.id, ana.id],
  [shop1.id, bruno.id],
  [shop2.id, carla.id],
] as const) {
  await prisma.shopMember.create({ data: { shopId, userId, joinedAt: new Date(Date.now() - 86_400_000) } });
}
await prisma.service.createMany({
  data: [
    { shopId: shop1.id, name: "Corte", priceCents: 3500, position: 0 },
    { shopId: shop1.id, name: "Barba", priceCents: 2500, position: 1 },
    { shopId: shop2.id, name: "Corte", priceCents: 4000, position: 0 },
  ],
});
// Everyone starts past the "Primeiros passos" (they have their own test in the API suite).
await prisma.user.updateMany({ data: { onboardingCompletedAt: new Date() } });

createApp().listen(3399, () => console.log("e2e API on http://localhost:3399"));
