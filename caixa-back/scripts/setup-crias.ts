/**
 * Sets up the Barbearia dos Crias: the shop, its partners and the real price
 * table (CRIAS_PRICE_LIST, in effect from 2026-12-01), so nobody has to type
 * the services in the app.
 *
 *   npm run shop:crias -- socio1@email.com socio2@email.com        # local database (.env)
 *   npm run shop:crias:prod -- socio1@email.com socio2@email.com   # production (.env.production)
 *
 * - A partner that already has an account is used as it is; a new one is
 *   asked for a name and a password (typed, hidden; never in the repository)
 *   and starts confirmed and approved.
 * - If one of them is already a partner of a shop, that shop is used (e.g.
 *   signed up through the site). Otherwise "Barbearia dos Crias" is created
 *   (the city is asked).
 * - The price table is applied by name: same name → new price (and active
 *   again); missing → added at the end. Running it again changes nothing.
 * - In production, .env.production needs DATABASE_URL (direct, without
 *   -pooler) and the SAME AUTH_SECRET as the Vercel project: it is part of
 *   every password hash.
 */
import type { Shop } from "@prisma/client";
import readline from "node:readline";
import { z } from "zod";
import { prisma } from "../src/database/prisma.ts";
import { emailSchema, newPasswordSchema, shopTextSchema } from "../src/forms/shared/schemas.ts";
import ServiceService from "../src/services/ServiceService.ts";
import UserService from "../src/services/UserService.ts";
import { SHOP_MAX_MEMBERS } from "../src/shared/constants.ts";
import { CRIAS_PRICE_LIST } from "../src/shared/servicePresets.ts";
import { formatBRL } from "../src/utils/moneyUtils.ts";

const SHOP_NAME = "Barbearia dos Crias";

type Partner = { user: { id: string; name: string }; shop: Shop | null };

function ask(question: string, { hidden = false } = {}): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Print the prompt once, then swallow the echoed characters (readline's own, undocumented hook).
      (rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput = (text) => {
        if (text.includes(question)) process.stdout.write(question);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function findOrCreateUser(email: string): Promise<Partner> {
  const existing = await prisma.user.findUnique({ where: { email }, include: { memberships: { where: { leftAt: null }, include: { shop: true } } } });
  if (existing) {
    if (existing.demoExpiresAt) throw new Error(`${email} é uma conta de demonstração.`);
    console.log(`• ${email}: conta já existe (${existing.name}).`);
    return { user: existing, shop: existing.memberships[0]?.shop ?? null };
  }
  console.log(`\nNova conta para ${email}`);
  const name = z.string().trim().min(1).max(80).parse(await ask("  Nome: "));
  const password = await ask("  Senha (mín. 10 caracteres): ", { hidden: true });
  if (password !== (await ask("  Confirme a senha: ", { hidden: true }))) throw new Error("As senhas não conferem.");
  const user = await UserService.create({ email, name, password: newPasswordSchema.parse(password) });
  console.log(`  ✔ conta criada (já confirmada e liberada).`);
  return { user, shop: null };
}

async function main() {
  const emails = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  if (emails.length === 0) throw new Error("Informe o e-mail de pelo menos um sócio: npm run shop:crias -- socio@email.com");
  if (emails.length > SHOP_MAX_MEMBERS) throw new Error(`No máximo ${SHOP_MAX_MEMBERS} sócios.`);
  const partners: Partner[] = [];
  for (const raw of emails) partners.push(await findOrCreateUser(emailSchema.parse(raw)));

  const shops = [...new Map(partners.flatMap((p) => (p.shop ? [[p.shop.id, p.shop] as const] : []))).values()];
  if (shops.length > 1) throw new Error(`Esses e-mails estão em barbearias diferentes (${shops.map((s) => s.name).join(", ")}). Cada conta participa de uma só.`);
  let shop = shops[0];
  if (shop) {
    console.log(`\nUsando a barbearia “${shop.name}” (${shop.city}).`);
  } else {
    const city = shopTextSchema("a cidade").parse(process.env.CAIXA_SHOP_CITY ?? (await ask(`\nCidade da ${SHOP_NAME}: `)));
    shop = await prisma.shop.create({ data: { name: SHOP_NAME, city } });
    console.log(`✔ Barbearia criada: ${SHOP_NAME} (${city}).`);
  }

  const { id: shopId } = shop;
  await prisma.$transaction(async (tx) => {
    for (const { user, shop: current } of partners) {
      if (current) continue;
      await tx.shopMember.create({ data: { shopId, userId: user.id } });
      await tx.user.update({ where: { id: user.id }, data: { pendingShopName: null, pendingShopCity: null } });
      console.log(`✔ ${user.name} agora é sócio.`);
    }
    if ((await tx.shopMember.count({ where: { shopId, leftAt: null } })) > SHOP_MAX_MEMBERS) throw new Error(`A barbearia passaria de ${SHOP_MAX_MEMBERS} sócios.`);
  });

  const result = await ServiceService.applyPriceList({ shopId }, CRIAS_PRICE_LIST);
  console.log(`\nTabela de preços (vigente desde 01/12/2026):`);
  for (const s of CRIAS_PRICE_LIST) {
    const tag = result.created.includes(s.name) ? "novo" : result.updated.includes(s.name) ? "atualizado" : "igual";
    console.log(`  ${s.name.padEnd(36, ".")} ${formatBRL(s.priceCents).padStart(10)}  (${tag})`);
  }
  console.log(`\n✔ Pronto: ${result.created.length} novos, ${result.updated.length} atualizados, ${result.unchanged.length} iguais.`);
}

main()
  .catch((error) => {
    const message = error instanceof z.ZodError ? error.issues.map((i) => i.message).join("\n") : error instanceof Error ? error.message : String(error);
    console.error(`\n✖ ${message}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
