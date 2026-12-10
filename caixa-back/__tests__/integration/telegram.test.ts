import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.ts";
import { setAiReader } from "../../src/services/telegram/ai.ts";
import { setTelegramTransport } from "../../src/services/telegram/telegramApi.ts";
import { ORIGIN, app, resetDatabase, twoPartnersAndStranger, type TestUser } from "./helpers.ts";

const SECRET = "test-webhook-secret-with-at-least-32-characters";

type Sent = { method: string; body: Record<string, unknown> };
let sent: Sent[] = [];
let updateId = 1000;

beforeEach(async () => {
  await resetDatabase();
  sent = [];
  setTelegramTransport(async (method, body) => {
    sent.push({ method, body });
    return {};
  });
});
afterEach(() => {
  setTelegramTransport(null);
  setAiReader(null);
});
afterAll(() => prisma.$disconnect());

const webhook = (update: object, secret: string | null = SECRET) => {
  const req = request(app).post("/api/telegram/webhook");
  if (secret) req.set("X-Telegram-Bot-Api-Secret-Token", secret);
  return req.send({ update_id: ++updateId, ...update });
};
const say = (chatId: number, text: string, type = "private") => webhook({ message: { message_id: 1, text, chat: { id: chatId, type }, from: { username: `u${chatId}` } } });
const tap = (chatId: number, data: string) => webhook({ callback_query: { id: `cb${updateId}`, data, message: { message_id: 7, chat: { id: chatId } } } });

/** Texts (sent or edited) to a chat, in order. */
const textsTo = (chatId: number) => sent.filter((s) => ["sendMessage", "editMessageText"].includes(s.method) && String(s.body.chat_id) === String(chatId)).map((s) => String(s.body.text));
const lastText = (chatId: number) => textsTo(chatId).at(-1) ?? "";
/** Button data of the last message with buttons sent to the chat. */
const lastButtons = (chatId: number): string[] => {
  const withButtons = sent.filter((s) => String(s.body.chat_id) === String(chatId) && s.body.reply_markup).at(-1);
  const rows = (withButtons?.body.reply_markup as { inline_keyboard: { callback_data: string }[][] } | undefined)?.inline_keyboard ?? [];
  return rows.flat().map((b) => b.callback_data);
};
/** Data of the button (in the last message with buttons) whose text contains `text`. */
const buttonWith = (chatId: number, text: string): string => {
  const withButtons = sent.filter((s) => String(s.body.chat_id) === String(chatId) && s.body.reply_markup).at(-1);
  const rows = (withButtons?.body.reply_markup as { inline_keyboard: { text: string; callback_data: string }[][] } | undefined)?.inline_keyboard ?? [];
  const found = rows.flat().find((b) => b.text.includes(text));
  if (!found) throw new Error(`No button with "${text}" in ${JSON.stringify(rows.flat().map((b) => b.text))}`);
  return found.callback_data;
};
const button = (chatId: number, prefix: string): string => {
  const data = lastButtons(chatId).find((d) => d.startsWith(`${prefix}:`));
  if (!data) throw new Error(`No ${prefix} button in ${JSON.stringify(lastButtons(chatId))}`);
  return data;
};

async function linkChat(member: TestUser, chatId: number) {
  const res = await member.agent.post("/api/v1/telegram/link").set("Origin", ORIGIN);
  expect(res.status).toBe(201);
  const token = new URL(res.body.data.url).searchParams.get("start");
  await say(chatId, `/start ${token}`);
}

async function setup() {
  const fx = await twoPartnersAndStranger();
  for (const [name, priceCents] of [
    ["Corte", 3000],
    ["Corte disfarçado", 3500],
    ["Barba", 2000],
  ] as const) {
    await fx.a.agent.post("/api/v1/services").set("Origin", ORIGIN).send({ name, priceCents });
  }
  await linkChat(fx.a, 111);
  await linkChat(fx.b, 222);
  await linkChat(fx.c, 333);
  sent = [];
  return fx;
}

describe("webhook", () => {
  it("without the secret header: 404, nothing handled", async () => {
    expect((await webhook({ message: { text: "oi", chat: { id: 1 } } }, null)).status).toBe(404);
    expect((await webhook({ message: { text: "oi", chat: { id: 1 } } }, "x".repeat(47))).status).toBe(404);
    expect(sent).toEqual([]);
  });

  it("an unlinked chat is told how to link; a group chat is refused", async () => {
    await say(999, "corte 30 pix");
    expect(lastText(999)).toContain("ainda não está ligado");
    await say(999, "oi", "group");
    expect(lastText(999)).toContain("conversa particular");
  });

  it("the same update twice is handled once", async () => {
    await twoPartnersAndStranger();
    const update = { update_id: 5, message: { text: "oi", chat: { id: 4 } } };
    await request(app).post("/api/telegram/webhook").set("X-Telegram-Bot-Api-Secret-Token", SECRET).send(update);
    await request(app).post("/api/telegram/webhook").set("X-Telegram-Bot-Api-Secret-Token", SECRET).send(update);
    expect(textsTo(4)).toHaveLength(1);
  });
});

describe("ligar o chat", () => {
  it("a one-time link ties the chat; used again it is refused", async () => {
    const { a } = await twoPartnersAndStranger();
    const res = await a.agent.post("/api/v1/telegram/link").set("Origin", ORIGIN);
    const token = new URL(res.body.data.url).searchParams.get("start");
    await say(50, `/start ${token}`);
    expect(lastText(50)).toContain("Pronto, Ana");
    expect((await a.agent.get("/api/v1/telegram")).body.data).toMatchObject({ enabled: true, linked: true, username: "u50" });
    await say(51, `/start ${token}`);
    expect(lastText(51)).toContain("inválido ou expirou");
    expect(await prisma.telegramLink.count()).toBe(1);
  });

  it("unlinking from the app tells the chat; then the chat is unknown", async () => {
    const { a } = await setup();
    expect((await a.agent.delete("/api/v1/telegram/link").set("Origin", ORIGIN)).status).toBe(204);
    expect(lastText(111)).toContain("desconectado");
    await say(111, "quanto fiz hoje");
    expect(lastText(111)).toContain("ainda não está ligado");
  });
});

describe("lançar atendimento", () => {
  it("text → draft → Salvar: saved only for the barber, in the Histórico; a second tap does nothing", async () => {
    const { a, b } = await setup();
    await say(111, "corte disfarçado 35 pix João");
    expect(lastText(111)).toContain("Corte disfarçado");
    expect(lastText(111)).toContain("Cliente novo: <b>João</b>"); // a new client: how to remember him?
    await say(111, "da rua 10");
    expect(lastText(111)).toContain("João · da rua 10 (novo)");
    expect(await prisma.appointment.count()).toBe(0); // nothing saved before "Salvar"
    const ok = button(111, "ok");
    await tap(111, ok);
    expect(lastText(111)).toContain("Salvo");
    await tap(111, ok);
    expect(lastText(111)).toContain("expirou");
    const rows = await prisma.appointment.findMany({ include: { client: true } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: a.user.id, totalCents: 3500, paymentMethod: "PIX", client: { name: "João", note: "da rua 10" } });
    // Two actions, like in the app: the client registered, then the appointment.
    expect((await a.agent.get("/api/v1/history?scope=me")).body.data.map((h: { summary: string }) => h.summary)).toEqual([expect.stringContaining("atendimento"), "Cadastrou o cliente “João”"]);
    expect((await b.agent.get("/api/v1/history?scope=me")).body.data).toHaveLength(0);
  });

  it("without payment it asks with buttons; Editar → Valor takes a typed total", async () => {
    await setup();
    await say(111, "barba");
    expect(lastText(111)).toContain("Como pagou?");
    await tap(111, button(111, "pay").replace(/:[A-Z]+$/, ":CASH"));
    await tap(111, button(111, "ed"));
    await tap(111, button(111, "ev"));
    await say(111, "25");
    expect(lastText(111)).toContain("R$ 25,00");
    await tap(111, button(111, "ok"));
    expect(await prisma.appointment.findFirst()).toMatchObject({ totalCents: 2500, paymentMethod: "CASH" });
  });

  it("/novo: service buttons, payment, client (or Pular), save — without typing", async () => {
    await setup();
    await say(111, "/novo");
    expect(lastText(111)).toContain("Qual serviço?");
    await tap(111, button(111, "svc"));
    await tap(111, button(111, "pay"));
    expect(lastText(111)).toContain("Cliente?");
    await tap(111, button(111, "nc"));
    await tap(111, button(111, "ok"));
    expect(await prisma.appointment.count()).toBe(1);
    await say(111, "/novo");
    await tap(111, button(111, "svc"));
    await tap(111, button(111, "pay"));
    await say(111, "Marcos");
    expect(lastText(111)).toContain("Como lembrar dele?");
    await say(111, "irmão do Ian");
    expect(lastText(111)).toContain("Marcos · irmão do Ian (novo)");
    await tap(111, button(111, "ok"));
    expect(await prisma.client.findFirst()).toMatchObject({ name: "Marcos", note: "irmão do Ian" });
  });

  it("Luan: the bot lists the barber's Luans with how to remember each; a new one needs a different Como lembrar", async () => {
    const { a, b } = await setup();
    const client = async (member: TestUser, name: string, note: string) => (await member.agent.post("/api/v1/clients").set("Origin", ORIGIN).send({ name, note })).body.data;
    const gordo = await client(a, "Luan", "o gordo");
    await client(a, "Luan", "da rua 15");
    await client(a, "Ian", "da esquina");
    await client(b, "Luan", "do Bruno"); // the partner's: never listed to Ana

    // "luan": both of Ana's Luans, a new one, or no client. No "Salvar" until he picks.
    await say(111, "corte 30 pix luan");
    expect(lastText(111)).toContain("Qual <b>Luan</b>?");
    expect(lastButtons(111).filter((d) => d.startsWith("cl:"))).toHaveLength(2);
    expect(() => buttonWith(111, "do Bruno")).toThrow();
    expect(lastButtons(111).some((d) => d.startsWith("ok:"))).toBe(false);
    await tap(111, buttonWith(111, "Luan · o gordo"));
    expect(lastText(111)).toContain("Luan · o gordo");
    await tap(111, button(111, "ok"));
    expect((await prisma.appointment.findFirst())?.clientId).toBe(gordo.id);

    // "luan gordo": only the one whose Como lembrar says so.
    await say(111, "corte 30 pix luan gordo");
    expect(lastButtons(111).filter((d) => d.startsWith("cl:"))).toHaveLength(1);
    await tap(111, button(111, "nc"));
    expect(lastButtons(111).some((d) => d.startsWith("ok:"))).toBe(true);
    await tap(111, button(111, "no"));

    // Another Luan: the bot shows the ones he has and refuses the same Como lembrar.
    await say(111, "corte 30 pix luan");
    await tap(111, button(111, "cn"));
    expect(lastText(111)).toContain("Você já tem: <b>Luan · o gordo</b>, <b>Luan · da rua 15</b>");
    await say(111, "O Gordo");
    expect(lastText(111)).toContain("Mande outro jeito de lembrar deste");
    await say(111, "o narigudo");
    expect(lastText(111)).toContain("Luan · o narigudo (novo)");
    await tap(111, button(111, "ok"));
    expect(await prisma.client.count({ where: { userId: a.user.id, name: "Luan" } })).toBe(3);
    expect(await prisma.appointment.count()).toBe(2);

    // Nobody called that yet: straight to "Como lembrar".
    await say(111, "corte 30 pix Kauã");
    expect(lastText(111)).toContain("Cliente novo: <b>Kauã</b>");
    expect(lastButtons(111).some((d) => d.startsWith("cl:"))).toBe(false);
  });

  it("a partner's draft cannot be used from another chat", async () => {
    await setup();
    await say(111, "corte 30 pix");
    const ok = button(111, "ok");
    await tap(222, ok);
    expect(lastText(222)).toContain("expirou");
    expect(await prisma.appointment.count()).toBe(0);
  });

  it("desfazer: the barber's own last action", async () => {
    const { a } = await setup();
    await say(111, "corte 30 pix");
    await tap(111, button(111, "ok"));
    // The partner cannot undo it with the same button data.
    await tap(222, button(111, "u"));
    expect(await prisma.appointment.count()).toBe(1);
    await say(111, "desfazer");
    await tap(111, button(111, "u"));
    expect(lastText(111)).toContain("Desfeito");
    expect(await prisma.appointment.count({ where: { userId: a.user.id } })).toBe(0);
  });
});

describe("consultas", () => {
  it("each barber sees only their own numbers", async () => {
    await setup();
    await say(111, "corte 30 pix");
    await tap(111, button(111, "ok"));
    await say(111, "quanto fiz hoje");
    expect(lastText(111)).toContain("R$ 30,00");
    await say(222, "quanto fiz hoje");
    expect(lastText(222)).toContain("nenhum atendimento");
    await say(222, "últimos atendimentos");
    expect(lastText(222)).toContain("ainda não lançou");
    await say(333, "fechamento");
    expect(lastText(333)).not.toContain("30,00");
  });

  it("relatórios: a link to the app", async () => {
    await setup();
    await say(111, "me manda o relatório");
    expect(lastText(111)).toContain("/relatorios");
  });
});

describe("contas da barbearia pelo bot", () => {
  it("paguei lâminas 32 → draft → Salvar: the shared expense, the partner told, the balance", async () => {
    const { b } = await setup();
    await say(111, "paguei lâminas 32");
    expect(lastText(111)).toContain("Dividido entre 2");
    await tap(111, button(111, "ok"));
    await new Promise((r) => setTimeout(r, 200));
    expect(await prisma.shopExpense.count()).toBe(1);
    expect(lastText(222)).toContain("Lâminas");
    await say(222, "quanto eu devo");
    expect(lastText(222)).toContain("Você deve <b>R$ 16,00</b> a Ana");
    expect((await b.agent.get("/api/v1/shared/balance")).body.data.myNetCents).toBe(-1600);
  });

  it("paguei aluguel → the month's fixed bill; a second time, who already paid", async () => {
    const { a } = await setup();
    await a.agent.post("/api/v1/shared/fixed-bills").set("Origin", ORIGIN).send({ name: "Aluguel", category: "RENT", amountCents: 150000, dueDay: 5 });
    await say(222, "paguei o aluguel");
    expect(lastText(222)).toContain("R$ 1.500,00");
    await tap(222, button(222, "ok"));
    expect(await prisma.shopExpense.findFirst()).toMatchObject({ paidByName: "Bruno Sócio", amountCents: 150000 });
    await say(111, "paguei aluguel");
    expect(lastText(111)).toContain("Bruno Sócio já pagou");
  });
});

describe("leitura inteligente", () => {
  it("reads what the rules did not; services off the list are dropped; it gets only names", async () => {
    await setup();
    const seen: { text: string; services: readonly string[] }[] = [];
    setAiReader(async (text, services) => {
      seen.push({ text, services });
      return { kind: "appointment", services: ["Corte", "Luzes"], amountCents: 3000, payment: "PIX", clientName: "Pedro", description: null, category: null };
    });
    await say(111, "mano acabei de passar a máquina no pedrão, trintão no pix");
    expect(seen[0]?.services).toEqual(["Corte", "Corte disfarçado", "Barba"]);
    expect(lastText(111)).toContain("leitura inteligente");
    await tap(111, button(111, "nc")); // Pedro: no client this time
    await tap(111, button(111, "ok"));
    expect(await prisma.appointment.findFirst({ include: { items: true } })).toMatchObject({ totalCents: 3000, items: [{ name: "Corte" }] });
  });
});
