import { randomUUID } from "node:crypto";
import type { Prisma, Shop } from "@prisma/client";
import type { Tx } from "../database/types.ts";
import { PAYMENT_METHODS } from "../shared/constants.ts";
import { DEMO_SERVICES } from "../shared/servicePresets.ts";
import { localDateTime } from "../utils/appointmentUtils.ts";
import { addDays, civilDateToDb } from "../utils/dateUtils.ts";
import { splitEqually } from "../utils/splitUtils.ts";
import { changesOf, runWithHistory, tracked } from "../shared/history.ts";
import HistoryService from "./HistoryService.ts";

/**
 * Fictional weeks of a demonstration shop: the demo service list, for
 * each fictional partner their own clients and appointments, and the shop's
 * shared bills (fixed bills, expenses, one settlement). Written
 * straight into the transaction (a demo is not an action of anyone's
 * Histórico). Every name and number here is made up.
 */
const DAYS = 21;
const CLIENTS = [
  [
    { name: "João Pedro", note: "do time de futsal" },
    { name: "Caio", note: "da rua 10" },
    { name: "Caio", note: "do mercado da praça" },
    { name: "Matheus", note: "filho do padeiro" },
    { name: "Lucas Silva", note: "do prédio azul" },
    { name: "Gabriel", note: "da turma da noite" },
    { name: "Rafa do 12", note: "do bloco B" },
    { name: "Thiago", note: "da oficina" },
    { name: "Vinícius", note: "do quiosque" },
    { name: "Enzo", note: "vai com o avô" },
    { name: "Davi", note: "do clube de xadrez" },
    { name: "Murilo", note: "do açougue" },
    { name: "Pedro Henrique", note: "da feira de sábado" },
  ],
  [
    { name: "Bruno", note: "da portaria" },
    { name: "Leandro", note: "do campo do bairro" },
    { name: "Igor", note: "da papelaria" },
    { name: "Felipe", note: "primo do Samuel" },
    { name: "Juninho", note: "da casa verde" },
    { name: "Renan", note: "do posto" },
    { name: "Samuel", note: "da bicicletaria" },
    { name: "Kauã", note: "do colégio da praça" },
    { name: "Arthur", note: "irmão do Otávio" },
    { name: "Otávio", note: "vai com o Arthur" },
    { name: "Wesley", note: "da loja de tintas" },
    { name: "Nicolas", note: "do condomínio do lago" },
  ],
] satisfies { name: string; note: string }[][];
/** Weights of each demo service (corte and disfarçado sell the most). */
const WEIGHTS = [6, 9, 5, 3, 3, 1, 2, 1, 1, 1];
const PAYMENT_WEIGHTS = [6, 3, 1, 2];

/** One of `list`, by weight. The lists here are never empty. */
const pick = <T>(list: readonly T[], weights: readonly number[]): T => {
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (const [i, w] of weights.entries()) if ((r -= w) < 0) return list[i] as T;
  return list.at(-1) as T;
};
const between = (min: number, max: number): number => min + Math.floor(Math.random() * (max - min + 1));
const hhmm = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export async function fillDemoShop(tx: Tx, shop: Shop, partners: { id: string; name: string }[]): Promise<void> {
  const partnerIds = partners.map((p) => p.id);
  const services = await tx.service.createManyAndReturn({
    data: DEMO_SERVICES.map((s, position) => ({ shopId: shop.id, name: s.name, priceCents: s.priceCents, icon: s.icon, position })),
  });
  const now = localDateTime(shop.timezone);
  const nowMinutes = Number(now.time.slice(0, 2)) * 60 + Number(now.time.slice(3));

  for (const [index, userId] of partnerIds.entries()) {
    const clients = await tx.client.createManyAndReturn({
      data: (CLIENTS[index] ?? []).map(({ name, note }) => ({ shopId: shop.id, userId, name, note })),
    });
    const appointments: Prisma.AppointmentCreateManyInput[] = [];
    const items: Prisma.AppointmentItemCreateManyInput[] = [];
    const owedOf = new Map<string, { cents: number; last: string }>();
    const barba = services[4];
    for (let back = DAYS - 1; back >= 0; back--) {
      const date = addDays(now.date, -back);
      if (new Date(`${date}T12:00:00Z`).getUTCDay() === 1) continue; // closed on Mondays
      const latest = back === 0 ? Math.min(nowMinutes - 20, 20 * 60) : 20 * 60;
      if (latest < 9 * 60) continue;
      const count = back === 0 ? between(2, 4) : between(4, 9);
      const times = Array.from({ length: count }, () => {
        const m = between(9 * 60, latest);
        return m - (m % 5);
      }).sort((x, y) => x - y);
      for (const minutes of times) {
        const chosen = [pick(services, WEIGHTS)];
        if (Math.random() < 0.15 && barba) chosen.push(barba); // + barba
        const id = randomUUID();
        const total = chosen.reduce((sum, s) => sum + s.priceCents, 0);
        const clientId = Math.random() < 0.6 ? (clients[between(0, clients.length - 1)]?.id ?? null) : null;
        // Livro da Pimenta: now and then a known client pays half, or nothing, and owes the rest.
        const owedCents = clientId && Math.random() < 0.07 ? (Math.random() < 0.5 ? total : Math.round(total / 2)) : 0;
        if (clientId && owedCents > 0) owedOf.set(clientId, { cents: (owedOf.get(clientId)?.cents ?? 0) + owedCents, last: date });
        appointments.push({
          id,
          shopId: shop.id,
          userId,
          date: civilDateToDb(date),
          time: hhmm(minutes),
          paymentMethod: owedCents === total ? null : pick(PAYMENT_METHODS, PAYMENT_WEIGHTS),
          owedCents,
          clientId,
          totalCents: total,
        });
        chosen.forEach((s, position) => items.push({ shopId: shop.id, userId, appointmentId: id, serviceId: s.id, name: s.name, priceCents: s.priceCents, position }));
      }
    }
    await tx.appointment.createMany({ data: appointments });
    await tx.appointmentItem.createMany({ data: items });
    await fillDemoTab(tx, shop, userId, clients, owedOf, now);
  }
  await fillDemoBills(tx, shop, partners);
}

/**
 * Livro da Pimenta of the demo: an old fiado written straight in the book
 * (from before the app) and, for the first client who owes, half paid back
 * by Pix on the last day they came. Balances never go below zero.
 */
async function fillDemoTab(tx: Tx, shop: Shop, userId: string, clients: { id: string }[], owedOf: Map<string, { cents: number; last: string }>, now: { date: string; time: string }): Promise<void> {
  const old = clients.at(-1);
  if (old) await tx.tabEntry.create({ data: { shopId: shop.id, userId, clientId: old.id, date: civilDateToDb(addDays(now.date, -DAYS)), amountCents: 4000, note: "Fiado antigo do caderno" } });
  const [first] = owedOf.entries();
  if (!first) return;
  const [clientId, owed] = first;
  const half = Math.floor(owed.cents / 2);
  if (half > 0) await tx.tabPayment.create({ data: { shopId: shop.id, userId, clientId, date: civilDateToDb(owed.last), time: owed.last === now.date ? now.time : "19:30", method: "PIX", amountCents: half } });
}

/**
 * Contas da barbearia of the demo: both partners joined before the first
 * day, three fixed bills (two paid this month), a few expenses each and one
 * settlement — so the balance, the bills "a pagar" and the mural have content.
 */
async function fillDemoBills(tx: Tx, shop: Shop, partners: { id: string; name: string }[]): Promise<void> {
  const [visitor, partner] = partners;
  if (!visitor || !partner) return;
  const today = localDateTime(shop.timezone).date;
  const first = addDays(today, -DAYS);
  await tx.shopMember.updateMany({ where: { shopId: shop.id }, data: { joinedAt: new Date(`${first}T03:00:00Z`) } });
  const ids = partners.map((p) => p.id);
  const nameOf = new Map(partners.map((p) => [p.id, p.name]));
  const month = today.slice(0, 7);
  const monthStart = `${month}-01` < first ? first : `${month}-01`;

  /** Each bill item as its author's action in the mural (real changes: undo works as in the app). */
  const logged = (author: { id: string; name: string }, fn: () => Promise<unknown>) =>
    runWithHistory(async (context) => {
      await fn();
      const changes = changesOf(context);
      await tx.historyAction.create({
        data: { scope: "SHOP", userId: author.id, shopId: shop.id, authorName: author.name, summary: HistoryService.describe(changes), changes: JSON.parse(JSON.stringify(changes)) as Prisma.InputJsonValue, sharedBills: true },
      });
    });

  const bill = (name: string, category: "RENT" | "INTERNET" | "ELECTRICITY", amountCents: number, dueDay: number, createdById: string) =>
    tracked(tx.fixedBill, "fixedBill").create({ data: { shopId: shop.id, name, category, amountCents, dueDay, startMonth: first.slice(0, 7), createdById } });
  const rent = await bill("Aluguel", "RENT", 160000, 5, visitor.id);
  const internet = await bill("Internet", "INTERNET", 11990, 15, partner.id);
  await logged(visitor, () => bill("Conta de luz", "ELECTRICITY", 24000, 20, visitor.id));

  const expense = async (payer: { id: string; name: string }, description: string, category: Prisma.ShopExpenseCreateManyInput["category"], amountCents: number, date: string, fixedBillId: string | null = null) => {
    const row = await tracked(tx.shopExpense, "shopExpense").create({
      data: { shopId: shop.id, paidById: payer.id, paidByName: payer.name, description, category, amountCents, date: civilDateToDb(date), fixedBillId, billMonth: fixedBillId ? date.slice(0, 7) : null },
    });
    await tracked(tx.expenseShare, "expenseShare").createMany({
      data: splitEqually(amountCents, ids, payer.id).map((s) => ({ shopId: shop.id, expenseId: row.id, userId: s.userId, userName: nameOf.get(s.userId) ?? "", shareCents: s.shareCents })),
    });
  };
  await logged(visitor, () => expense(visitor, "Lâminas", "BLADES", 3200, addDays(today, -12)));
  await logged(partner, () => expense(partner, "Pomada e shampoo", "PRODUCTS", 8990, addDays(today, -8)));
  await logged(partner, () => expense(partner, "Aluguel", "RENT", 160000, monthStart, rent.id));
  await logged(visitor, () => expense(visitor, "Internet", "INTERNET", 11990, monthStart, internet.id));
  await logged(visitor, () =>
    tracked(tx.settlement, "settlement").create({
      data: { shopId: shop.id, fromUserId: visitor.id, fromName: visitor.name, toUserId: partner.id, toName: partner.name, amountCents: 30000, date: civilDateToDb(addDays(today, -1)), paymentMethod: "PIX", createdById: visitor.id },
    }),
  );
  // After the settlement: still open, so the visitor can try "Desfazer" on it.
  await logged(visitor, () => expense(visitor, "Produtos de limpeza", "CLEANING", 2450, addDays(today, -1)));
}
