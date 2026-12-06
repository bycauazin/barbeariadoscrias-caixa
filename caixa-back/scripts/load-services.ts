/**
 * Loads one shop's OWN services and prices, straight into the database, from
 * the operator's computer. It is the only way besides the partners typing them
 * in the app: the admin screen never shows or changes prices, and no shop's
 * table is ever copied to another.
 *
 *   npm run shop:services -- pessoa@email.com servicos.csv        # local database (.env)
 *   npm run shop:services:prod -- pessoa@email.com servicos.csv   # production (.env.production)
 *
 * The file has one service per line, "Nome;Preço" or "Nome;Preço;ícone"
 * (a header line and lines starting with # are skipped):
 *
 *   Nome;Preço;Ícone
 *   Corte;35,00
 *   Corte + barba;R$ 55,00;sparkles
 *   Sobrancelha;10
 *
 * - The e-mail is of anyone in the shop; the services go to that person's
 *   current shop (never to another one).
 * - Applied by name: same name → new price (and active again); missing →
 *   added at the end; services not in the file stay as they are. Running it
 *   again changes nothing.
 * - It shows the list and asks before writing ("--sim" skips the question).
 * - Ícones: scissors (default), scissors-line-dashed, sparkles, brush,
 *   paintbrush, palette, flame, eye, ruler, star.
 */
import { readFileSync } from "node:fs";
import readline from "node:readline";
import { z } from "zod";
import { prisma } from "../src/database/prisma.ts";
import { emailSchema } from "../src/forms/shared/schemas.ts";
import ServiceService from "../src/services/ServiceService.ts";
import { formatBRL } from "../src/utils/moneyUtils.ts";
import { parseList } from "./price-list.ts";

function ask(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const [rawEmail, file] = args.filter((a) => !a.startsWith("-"));
  if (!rawEmail || !file) throw new Error("Use: npm run shop:services -- pessoa@email.com servicos.csv");
  const email = emailSchema.parse(rawEmail);
  const list = parseList(readFileSync(file, "utf8").replace(/^﻿/, ""));

  const user = await prisma.user.findUnique({ where: { email }, include: { memberships: { where: { leftAt: null }, include: { shop: true } } } });
  if (!user) throw new Error(`Nenhuma conta com o e-mail ${email}.`);
  if (user.demoExpiresAt) throw new Error(`${email} é uma conta de demonstração.`);
  const shop = user.memberships[0]?.shop;
  if (!shop) throw new Error(`${user.name} ainda não tem barbearia (confirmou o e-mail?).`);

  const current = await prisma.service.findMany({ where: { shopId: shop.id } });
  const byName = new Map(current.map((s) => [s.name.trim().toLowerCase(), s]));
  console.log(`\nBarbearia “${shop.name}” (${shop.city}), de ${user.name}:`);
  for (const s of list) {
    const old = byName.get(s.name.toLowerCase());
    const tag = !old ? "novo" : old.priceCents !== s.priceCents || !old.active ? `era ${formatBRL(old.priceCents)}${old.active ? "" : ", desativado"}` : "igual";
    console.log(`  ${s.name.padEnd(36, ".")} ${formatBRL(s.priceCents).padStart(10)}  (${tag})`);
  }
  if (!args.includes("--sim") && !/^s(im)?$/i.test((await ask("\nGravar esses serviços? (s/N) ")).trim())) {
    console.log("Nada foi gravado.");
    return;
  }
  const result = await ServiceService.applyPriceList({ shopId: shop.id }, list);
  console.log(`\n✔ Pronto: ${result.created.length} novos, ${result.updated.length} atualizados, ${result.unchanged.length} iguais.`);
}

if (import.meta.main) {
  main()
    .catch((error) => {
      const message = error instanceof z.ZodError ? error.issues.map((i) => i.message).join("\n") : error instanceof Error ? error.message : String(error);
      console.error(`\n✖ ${message}`);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
