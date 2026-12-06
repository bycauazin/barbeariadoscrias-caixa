import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.ts";
import { localDateTime } from "../../src/utils/appointmentUtils.ts";
import { addDays } from "../../src/utils/dateUtils.ts";
import { ORIGIN, createLoggedInUser, createShop, resetDatabase, type TestUser } from "./helpers.ts";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const today = () => localDateTime("America/Sao_Paulo").date;
const month = () => today().slice(0, 7);

async function setup(names = ["Ana", "Bruno"]) {
  const members: TestUser[] = [];
  for (const name of names) members.push(await createLoggedInUser({ name }));
  const shop = await createShop({ name: "Barbearia Teste" }, members);
  const send = (member: TestUser, method: "get" | "post" | "put" | "patch" | "delete", path: string, body?: object) =>
    member.agent[method](`/api/v1${path}`).set("Origin", ORIGIN).send(body);
  const [a, b] = members as [TestUser, TestUser];
  return { a, b, members, shop, send };
}

describe("despesas compartilhadas", () => {
  it("splits in equal parts among the partners; the extra cent stays with whoever paid", async () => {
    const { a, b, send } = await setup();
    const res = await send(a, "post", "/shared/expenses", { description: "Lâminas", category: "BLADES", amountCents: 3201 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ amountCents: 3201, myShareCents: 1601, paidBy: { name: "Ana", isMe: true }, canEdit: true });
    const seenByB = (await b.agent.get(`/api/v1/shared/expenses/${res.body.data.id}`)).body.data;
    expect(seenByB).toMatchObject({ myShareCents: 1600, canEdit: false, paidBy: { isMe: false } });
    const balance = (await b.agent.get("/api/v1/shared/balance")).body.data;
    expect(balance.myNetCents).toBe(-1600);
    expect(balance.debts).toEqual([{ from: { id: b.user.id, name: "Bruno", isMe: true }, to: { id: a.user.id, name: "Ana", isMe: false }, amountCents: 1600 }]);
  });

  it("a partner who joined later is not in the split of an older expense", async () => {
    const { a, send, shop } = await setup(["Ana"]);
    const late = await createLoggedInUser({ name: "Caio" });
    await prisma.shopMember.create({ data: { shopId: shop.id, userId: late.user.id, joinedAt: new Date() } });
    const yesterday = addDays(today(), -1);
    await prisma.shopMember.updateMany({ where: { userId: a.user.id }, data: { joinedAt: new Date(Date.now() - 10 * 86_400_000) } });
    const old = (await send(a, "post", "/shared/expenses", { description: "Luz", category: "ELECTRICITY", amountCents: 10000, date: yesterday })).body.data;
    expect(old.shares).toEqual([{ name: "Ana", isMe: true, shareCents: 10000 }]);
    const now = (await send(a, "post", "/shared/expenses", { description: "Água", category: "WATER", amountCents: 10000 })).body.data;
    expect(now.shares.map((s: { shareCents: number }) => s.shareCents)).toEqual([5000, 5000]);
  });

  it("refuses a date in the future and a date before the payer joined", async () => {
    const { a, send } = await setup();
    expect((await send(a, "post", "/shared/expenses", { description: "Luz", category: "ELECTRICITY", amountCents: 100, date: addDays(today(), 1) })).body.fields.date).toBe("A data não pode ser no futuro.");
    expect((await send(a, "post", "/shared/expenses", { description: "Luz", category: "ELECTRICITY", amountCents: 100, date: addDays(today(), -30) })).body.fields.date).toBe(
      "Nessa data você ainda não era sócio desta barbearia.",
    );
  });

  it("only the payer edits; editing the amount splits again", async () => {
    const { a, b, send } = await setup();
    const e = (await send(a, "post", "/shared/expenses", { description: "Produtos", category: "PRODUCTS", amountCents: 4000 })).body.data;
    expect((await send(b, "put", `/shared/expenses/${e.id}`, { description: "x", category: "OTHER", amountCents: 10 })).status).toBe(403);
    const edited = (await send(a, "put", `/shared/expenses/${e.id}`, { description: "Pomadas", category: "PRODUCTS", amountCents: 6000 })).body.data;
    expect(edited.shares.map((s: { shareCents: number }) => s.shareCents)).toEqual([3000, 3000]);
  });
});

describe("mural, histórico e acertos", () => {
  it("the mural shows the shared bills to both; only the author undoes", async () => {
    const { a, b, send } = await setup();
    const res = await send(a, "post", "/shared/expenses", { description: "Lâminas", category: "BLADES", amountCents: 3200 });
    const actionId = String(res.headers["x-history-action"]);
    await send(a, "post", "/services", { name: "Corte", priceCents: 3000 }); // shop history, not the mural
    const mural = (await b.agent.get("/api/v1/history?scope=bills")).body.data;
    expect(mural.map((h: { summary: string }) => h.summary)).toEqual(["Lançou Lâminas (Lâminas e descartáveis): R$ 32,00, dividido entre 2"]);
    expect(mural[0]).toMatchObject({ author: { name: "Ana", isMe: false }, canUndo: false, sharedBills: true });
    expect((await send(b, "post", `/history/${actionId}/undo`)).status).toBe(403);
    expect((await send(a, "post", `/history/${actionId}/undo`)).status).toBe(200);
    expect(await prisma.shopExpense.count()).toBe(0);
    expect(await prisma.expenseShare.count()).toBe(0);
  });

  it("a settlement cuts the balance; an expense that went into a settlement can no longer be undone or deleted", async () => {
    const { a, b, send } = await setup();
    const res = await send(a, "post", "/shared/expenses", { description: "Aluguel", category: "RENT", amountCents: 170000 });
    const actionId = String(res.headers["x-history-action"]);
    const settle = await send(b, "post", "/shared/settlements", { partnerId: a.user.id, direction: "PAID", amountCents: 85000, paymentMethod: "PIX" });
    expect(settle.status).toBe(201);
    const balance = (await a.agent.get("/api/v1/shared/balance")).body.data;
    expect(balance).toMatchObject({ myNetCents: 0, debts: [] });
    const undo = await send(a, "post", `/history/${actionId}/undo`);
    expect(undo.status).toBe(409);
    expect(undo.body.message).toContain("já entrou num acerto");
    expect((await send(a, "delete", `/shared/expenses/${res.body.data.id}`)).status).toBe(409);
    // The description can still be fixed.
    expect((await send(a, "put", `/shared/expenses/${res.body.data.id}`, { description: "Aluguel de dezembro", category: "RENT", amountCents: 170000 })).status).toBe(200);
    // Undoing the settlement itself is fine (its author), and then the expense can go.
    const settleAction = String(settle.headers["x-history-action"]);
    expect((await send(b, "post", `/history/${settleAction}/undo`)).status).toBe(200);
  });

  it("refuses to settle with yourself", async () => {
    const { a, send } = await setup();
    expect((await send(a, "post", "/shared/settlements", { partnerId: a.user.id, direction: "PAID", amountCents: 100, paymentMethod: "PIX" })).status).toBe(422);
  });
});

describe("contas fixas", () => {
  it("shows as a pagar; 'eu paguei' becomes the month's expense, once per month", async () => {
    const { a, b, send } = await setup();
    const bill = (await send(a, "post", "/shared/fixed-bills", { name: "Aluguel", category: "RENT", amountCents: 150000, dueDay: 5 })).body.data;
    let overview = (await b.agent.get("/api/v1/shared")).body.data;
    expect(overview.bills[0]).toMatchObject({ name: "Aluguel", status: "PENDING", amountCents: 150000, dueDate: `${month()}-05` });
    expect((await send(b, "post", `/shared/fixed-bills/${bill.id}/pay`, {})).status).toBe(201);
    const again = await send(a, "post", `/shared/fixed-bills/${bill.id}/pay`, {});
    expect(again.status).toBe(409);
    expect(again.body.message).toBe("Bruno já pagou essa conta neste mês.");
    overview = (await a.agent.get("/api/v1/shared")).body.data;
    expect(overview.bills[0]).toMatchObject({ status: "PAID", payment: { paidByName: "Bruno", isMe: false } });
    expect(overview.balance.myNetCents).toBe(-75000);
    expect((await a.agent.get("/api/v1/history?scope=bills")).body.data[0].summary).toBe(`Pagou Aluguel de ${month().slice(5, 7)}/${month().slice(0, 4)}: R$ 1.500,00, dividido entre 2`);
  });

  it("a new amount counts from then on: a month already paid keeps its expense", async () => {
    const { a, send } = await setup();
    const bill = (await send(a, "post", "/shared/fixed-bills", { name: "Internet", category: "INTERNET", amountCents: 10000, dueDay: 31 })).body.data;
    await send(a, "post", `/shared/fixed-bills/${bill.id}/pay`, {});
    await send(a, "patch", `/shared/fixed-bills/${bill.id}`, { amountCents: 12000 });
    const overview = (await a.agent.get("/api/v1/shared")).body.data;
    expect(overview.bills[0]).toMatchObject({ amountCents: 10000, currentAmountCents: 12000, status: "PAID" });
  });

  it("only who registered it edits; a paid bill is closed, not deleted", async () => {
    const { a, b, send } = await setup();
    const bill = (await send(a, "post", "/shared/fixed-bills", { name: "Luz", category: "ELECTRICITY", amountCents: 20000, dueDay: 10 })).body.data;
    expect((await send(b, "patch", `/shared/fixed-bills/${bill.id}`, { amountCents: 1 })).status).toBe(403);
    await send(b, "post", `/shared/fixed-bills/${bill.id}/pay`, {});
    expect((await send(a, "delete", `/shared/fixed-bills/${bill.id}`)).status).toBe(204);
    // Closed after the last month paid (this one), kept for it.
    expect((await prisma.fixedBill.findUnique({ where: { id: bill.id } }))?.endMonth).toBe(month());
    expect((await a.agent.get("/api/v1/shared")).body.data.bills).toHaveLength(1);
  });

  it("'não houve este mês': stops being a pagar, cannot be paid until unmarked, shows in the mural", async () => {
    const { a, b, send } = await setup();
    const bill = (await send(a, "post", "/shared/fixed-bills", { name: "Luz", category: "ELECTRICITY", amountCents: 20000, dueDay: 10 })).body.data;
    expect((await send(b, "post", `/shared/fixed-bills/${bill.id}/skip`, { month: month() })).status).toBe(200);
    let overview = (await a.agent.get("/api/v1/shared")).body.data;
    expect(overview.bills[0]).toMatchObject({ status: "SKIPPED", skip: { isMe: false, canUndo: false } });
    expect((await send(b, "post", `/shared/fixed-bills/${bill.id}/skip`, { month: month() })).status).toBe(409);
    const pay = await send(a, "post", `/shared/fixed-bills/${bill.id}/pay`, {});
    expect(pay.status).toBe(409);
    expect(pay.body.message).toContain("não houve “Luz”");
    expect((await b.agent.get("/api/v1/history?scope=bills")).body.data[0].summary).toBe(`Marcou que não houve “Luz” em ${month().slice(5, 7)}/${month().slice(0, 4)}`);
    // Only who marked it unmarks it; then it can be paid.
    expect((await send(a, "post", `/shared/fixed-bills/${bill.id}/unskip`, { month: month() })).status).toBe(403);
    expect((await send(b, "post", `/shared/fixed-bills/${bill.id}/unskip`, { month: month() })).status).toBe(204);
    overview = (await a.agent.get("/api/v1/shared")).body.data;
    expect(overview.bills[0].status).toBe("PENDING");
    expect((await send(a, "post", `/shared/fixed-bills/${bill.id}/pay`, {})).status).toBe(201);
    // A paid month cannot be marked.
    expect((await send(b, "post", `/shared/fixed-bills/${bill.id}/skip`, { month: month() })).status).toBe(409);
  });

  it("'não houve' is undone in the Histórico too, and a future month cannot be marked", async () => {
    const { a, send } = await setup();
    const bill = (await send(a, "post", "/shared/fixed-bills", { name: "Água", category: "WATER", amountCents: 9000, dueDay: 10 })).body.data;
    const next = addDays(`${month()}-28`, 7).slice(0, 7);
    expect((await send(a, "post", `/shared/fixed-bills/${bill.id}/skip`, { month: next })).body.fields.month).toBe("Só dá para marcar meses que já chegaram.");
    const res = await send(a, "post", `/shared/fixed-bills/${bill.id}/skip`, { month: month() });
    expect((await send(a, "post", `/history/${res.headers["x-history-action"]}/undo`)).status).toBe(200);
    expect(await prisma.fixedBillSkip.count()).toBe(0);
  });

  it("closing from a month keeps the unpaid months before it, hides the ones after, and can be reopened", async () => {
    const { a, b, send } = await setup();
    const past = addDays(`${month()}-01`, -40).slice(0, 7); // two months ago
    const last = addDays(`${month()}-01`, -1).slice(0, 7); // last month
    const bill = (await send(a, "post", "/shared/fixed-bills", { name: "Aluguel", category: "RENT", amountCents: 150000, dueDay: 5, startMonth: past })).body.data;
    expect((await send(b, "patch", `/shared/fixed-bills/${bill.id}`, { endMonth: last })).status).toBe(403);
    expect((await send(a, "patch", `/shared/fixed-bills/${bill.id}`, { endMonth: addDays(`${past}-01`, -1).slice(0, 7) })).body.fields.endMonth).toContain("começa em");
    expect((await send(a, "patch", `/shared/fixed-bills/${bill.id}`, { endMonth: last })).body.data.endMonth).toBe(last);
    const at = async (m: string) => (await a.agent.get(`/api/v1/shared?month=${m}`)).body.data.bills;
    expect((await at(past))[0]).toMatchObject({ status: "PENDING" }); // still owed
    expect(await at(month())).toEqual([]); // closed
    expect((await send(a, "post", `/shared/fixed-bills/${bill.id}/pay`, { month: month() })).status).toBe(409);
    expect((await send(a, "post", `/shared/fixed-bills/${bill.id}/pay`, { month: past, date: today() })).status).toBe(201);
    // Cannot end before a month already paid.
    expect((await send(a, "patch", `/shared/fixed-bills/${bill.id}`, { endMonth: addDays(`${past}-01`, -1).slice(0, 7) })).status).toBe(422);
    expect((await a.agent.get("/api/v1/history?scope=bills")).body.data[1].summary).toBe(`Encerrou a conta fixa “Aluguel” depois de ${last.slice(5, 7)}/${last.slice(0, 4)}`);
    expect((await send(a, "patch", `/shared/fixed-bills/${bill.id}`, { endMonth: null })).body.data.endMonth).toBeNull();
    expect(await at(month())).toHaveLength(1);
  });
});

describe("sair da barbearia e excluir conta", () => {
  it("only with the balance at zero", async () => {
    const { a, b, send } = await setup();
    await send(a, "post", "/shared/expenses", { description: "Lâminas", category: "BLADES", amountCents: 2000 });
    expect((await send(b, "post", "/shop/leave")).status).toBe(409);
    const del = await send(b, "delete", "/me", { currentPassword: b.credentials.password });
    expect(del.status).toBe(409);
    await send(b, "post", "/shared/settlements", { partnerId: a.user.id, direction: "PAID", amountCents: 1000, paymentMethod: "CASH" });
    expect((await send(b, "post", "/shop/leave")).status).toBe(204);
    expect((await b.agent.get("/api/v1/shared")).status).toBe(403);
    // A still sees the history with B's name; B is listed as a former partner, quitado.
    const balance = (await a.agent.get("/api/v1/shared/balance")).body.data;
    expect(balance.partners.find((p: { name: string }) => p.name === "Bruno")).toMatchObject({ active: false, netCents: 0 });
  });
});

describe("avisos no Telegram", () => {
  const sent: { method: string; body: Record<string, unknown> }[] = [];
  afterEach(() => {
    sent.length = 0;
  });

  it("the other partner (linked) hears about a shared expense — never about appointments", async () => {
    const { setTelegramTransport } = await import("../../src/services/telegram/telegramApi.ts");
    setTelegramTransport(async (method, body) => {
      sent.push({ method, body });
      return {};
    });
    const { a, b, send } = await setup();
    await prisma.telegramLink.create({ data: { userId: b.user.id, chatId: 222n } });
    await prisma.telegramLink.create({ data: { userId: a.user.id, chatId: 111n } });
    await send(a, "post", "/shared/expenses", { description: "Lâminas", category: "BLADES", amountCents: 3200 });
    await new Promise((r) => setTimeout(r, 200));
    expect(sent.map((s) => s.body.chat_id)).toEqual(["222"]);
    expect(String(sent[0]?.body.text)).toContain("Lâminas");
    setTelegramTransport(null);
  });
});
