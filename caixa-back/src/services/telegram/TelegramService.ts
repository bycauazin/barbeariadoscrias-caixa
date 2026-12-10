import type { ExpenseCategory, PaymentMethod } from "@prisma/client";
import { env } from "../../config/env.ts";
import AppointmentDao from "../../daos/AppointmentDao.ts";
import HistoryDao from "../../daos/HistoryDao.ts";
import RequestCounterDao from "../../daos/RequestCounterDao.ts";
import ServiceDao from "../../daos/ServiceDao.ts";
import ShopMemberDao from "../../daos/ShopMemberDao.ts";
import TelegramDao from "../../daos/TelegramDao.ts";
import { withTransaction } from "../../database/transaction.ts";
import { EXPENSE_CATEGORY_LABELS, PAYMENT_LABELS, PAYMENT_METHODS, TELEGRAM_DRAFT_TTL_MINUTES, TELEGRAM_LINK_TTL_MINUTES } from "../../shared/constants.ts";
import { AppError } from "../../shared/errors.ts";
import { changesOf, runWithHistory, scopeOf } from "../../shared/history.ts";
import type { MemberScope } from "../../shared/scope.ts";
import { dbToCivilDate } from "../../utils/dateUtils.ts";
import { localDateTime } from "../../utils/appointmentUtils.ts";
import AppointmentService from "../AppointmentService.ts";
import ClientService from "../ClientService.ts";
import HistoryService from "../HistoryService.ts";
import logger from "../logger.ts";
import ReportService from "../ReportService.ts";
import AuthTokenService from "../security/AuthTokenService.ts";
import SharedBillsService from "../SharedBillsService.ts";
import { readWithAI } from "./ai.ts";
import * as msg from "./messages.ts";
import { distribute, matchBills, parseAmount, parseMessage, type Parsed, type Query, type ServiceOption } from "./parser.ts";
import { telegramApi, type Buttons, type TelegramUpdate } from "./telegramApi.ts";

type Item = { serviceId: string; name: string; priceCents: number };

/** What a draft keeps between messages (JSON in telegram_drafts). */
type AppointmentDraft = {
  kind: "appointment";
  items: Item[];
  paymentMethod: PaymentMethod | null;
  /** The client's name as typed ("Luan"), until the barber says which Luan it is. */
  clientName: string | null;
  /** The registered client chosen from the list. */
  client?: { id: string; label: string } | null;
  /** A client to register on "Salvar" (name and "Como lembrar"). */
  newClient?: { name: string; note: string } | null;
  /** The bot is waiting for a typed total, client name or "Como lembrar". */
  awaiting: "price" | "client" | "note" | null;
  /** Service ids behind the "svc" buttons (button data is limited to 64 bytes). */
  choices: string[];
  /** Client ids behind the "cl" buttons (the Luans the name matches). */
  clientChoices?: string[];
  viaAI: boolean;
  /** /novo: ask "cliente?" (with "Pular") once the payment is chosen. */
  askClient?: boolean;
};
type ExpenseDraft = { kind: "expense"; description: string; category: ExpenseCategory; amountCents: number };
type BillDraft = { kind: "bill"; billId: string; name: string; amountCents: number; month: string };
type Draft = AppointmentDraft | ExpenseDraft | BillDraft;

type Chat = { id: number | string; username: string | null };
type Member = { scope: MemberScope; userId: string; name: string };

const PER_ROW = 2;
const TOP_SERVICE_BUTTONS = 8;
const CLIENT_BUTTONS = 8;

const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
type ClientRow = { id: string; name: string; number: number; note: string | null };
/** "Luan · o gordo" (or "Luan #0012" for a client registered before "Como lembrar"). */
const clientLabel = (c: ClientRow) => (c.note ? `${c.name} · ${c.note}` : `${c.name} #${String(c.number).padStart(4, "0")}`);
/** The typed name is still waiting for the barber to say which client it is. */
const clientPending = (d: AppointmentDraft) => Boolean(d.clientName && !d.client && !d.newClient);

const expiresAt = () => new Date(Date.now() + TELEGRAM_DRAFT_TTL_MINUTES * 60_000);
const rows = (buttons: Buttons[number]): Buttons => {
  const out: Buttons = [];
  for (let i = 0; i < buttons.length; i += PER_ROW) out.push(buttons.slice(i, i + PER_ROW));
  return out;
};
const errorText = (error: unknown): string | null => {
  if (!(error instanceof AppError)) return null;
  const fields = (error as AppError & { fields?: Record<string, string> }).fields;
  const first = fields ? Object.values(fields)[0] : undefined;
  return first ?? error.message;
};

/**
 * The Telegram bot. A chat is tied to one user (linked from the app with a
 * one-time link); everything the bot does goes through that user's own scope
 * (shop from their membership, never from the message), so it can only show
 * and change what the app would let them. Appointments and shared bills are
 * never saved from a message alone: the bot shows a draft and waits for
 * "Salvar". Saves go to the Histórico like in the app.
 */
class TelegramService {
  enabled(): boolean {
    return Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_BOT_USERNAME);
  }

  // ───── App side (Configurações → Telegram) ─────

  async status(userId: string) {
    const link = await TelegramDao.findLinkByUser(userId);
    return {
      enabled: this.enabled(),
      botUsername: env.TELEGRAM_BOT_USERNAME ?? null,
      linked: Boolean(link),
      username: link?.username ?? null,
      linkedAt: link?.linkedAt ?? null,
    };
  }

  /** A one-time link that opens the bot and ties the chat to this user. */
  async createLink(userId: string) {
    if (!this.enabled()) throw new AppError("TELEGRAM_OFF", "O bot do Telegram ainda não foi configurado neste servidor.", 409);
    const token = await AuthTokenService.issue(userId, "TELEGRAM_LINK", TELEGRAM_LINK_TTL_MINUTES);
    return { url: `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=${token}`, expiresInMinutes: TELEGRAM_LINK_TTL_MINUTES };
  }

  async unlink(userId: string): Promise<void> {
    const link = await TelegramDao.findLinkByUser(userId);
    await TelegramDao.unlink(userId);
    if (link) await telegramApi.sendMessage(String(link.chatId), msg.unlinked()).catch(() => undefined);
  }

  // ───── Bot side ─────

  /** One update from Telegram (webhook or polling). Never throws: a failing update must not be retried forever. */
  async handleUpdate(update: TelegramUpdate): Promise<void> {
    try {
      if (update.update_id !== undefined && !(await this.firstTime(update.update_id))) return;
      if (update.callback_query) await this.onButton(update.callback_query);
      else if (update.message?.text && update.message.chat) {
        const chat = { id: update.message.chat.id, username: update.message.from?.username ?? null };
        if (update.message.chat.type && update.message.chat.type !== "private") {
          await telegramApi.sendMessage(chat.id, "Eu só funciono em conversa particular, para ninguém ver o seu caixa.");
          return;
        }
        await this.onText(chat, update.message.text);
      }
    } catch (error) {
      logger.error("Telegram update failed", { error });
      const chatId = update.message?.chat?.id ?? update.callback_query?.message?.chat?.id;
      if (chatId !== undefined) await telegramApi.sendMessage(chatId, msg.somethingWrong()).catch(() => undefined);
    }
  }

  /** Telegram may deliver an update twice: only the first counts. */
  async firstTime(updateId: number): Promise<boolean> {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    return (await RequestCounterDao.increment(`telegram-update:${updateId}`, day)) === 1;
  }

  /** The chat's user and their shop, or null (after telling them why). */
  async memberOf(chatId: number | string): Promise<Member | null> {
    const link = await TelegramDao.findLinkByChat(chatId);
    const user = link?.user;
    if (!user || !user.approvedAt || !user.emailVerifiedAt || (user.demoExpiresAt && user.demoExpiresAt <= new Date())) {
      await telegramApi.sendMessage(chatId, msg.notLinked());
      return null;
    }
    const membership = await ShopMemberDao.findActiveByUser(user.id);
    if (!membership) {
      await telegramApi.sendMessage(chatId, msg.noShop());
      return null;
    }
    const scope: MemberScope = Object.freeze({ userId: user.id, shopId: membership.shopId, timezone: membership.shop.timezone, shopName: membership.shop.name });
    return { scope, userId: user.id, name: user.name };
  }

  async onText(chat: Chat, raw: string): Promise<void> {
    const text = raw.trim().slice(0, 500);
    const start = /^\/start(?:@\w+)?\s+(\S+)$/.exec(text);
    if (start?.[1]) return this.linkChat(chat, start[1]);

    const member = await this.memberOf(chat.id);
    if (!member) return;
    await TelegramDao.deleteStaleDrafts(member.userId);
    const services = await this.services(member.scope);

    // A typed total or client name for the draft that asked for it.
    if (await this.answerAwaiting(chat, member, text, services)) return;

    let parsed: Parsed = parseMessage(text, services);
    let viaAI = false;
    if (parsed.type === "unknown" && parsed.reason !== "empty") {
      void telegramApi.sendChatAction(chat.id, "typing").catch(() => undefined);
      const read = await readWithAI(member.userId, text, services);
      if (read === "limit") return void (await telegramApi.sendMessage(chat.id, msg.aiLimit()));
      if (read && read.type !== "unknown") {
        parsed = read;
        viaAI = true;
      } else if (read) parsed = read;
    }

    switch (parsed.type) {
      case "query":
        return this.answerQuery(chat, member, parsed.query);
      case "command":
        if (parsed.command === "novo") return this.startAppointment(chat, member, { items: [], paymentMethod: null, clientName: null, viaAI: false, askClient: true });
        if (parsed.command === "desconectar") return this.unlink(member.userId);
        if (parsed.command === "undo") return this.offerUndo(chat, member);
        return void (await telegramApi.sendMessage(chat.id, msg.help(member.name)));
      case "appointment":
        return this.startAppointment(chat, member, { items: parsed.items, paymentMethod: parsed.paymentMethod, clientName: parsed.clientName, viaAI });
      case "expense":
        return this.startExpense(chat, member, parsed, viaAI);
      default:
        await telegramApi.sendMessage(chat.id, msg.notUnderstood(parsed.reason));
    }
  }

  async services(scope: MemberScope): Promise<ServiceOption[]> {
    return (await ServiceDao.list(scope)).map((s) => ({ id: s.id, name: s.name, priceCents: s.priceCents }));
  }

  // ── Linking ──

  async linkChat(chat: Chat, token: string): Promise<void> {
    try {
      const name = await withTransaction(async (tx) => {
        const record = await AuthTokenService.consume(token, "TELEGRAM_LINK", { tx });
        await TelegramDao.link(record.userId, chat.id, chat.username, { tx });
        return (await tx.user.findUnique({ where: { id: record.userId }, select: { name: true } }))?.name;
      });
      await telegramApi.sendMessage(chat.id, msg.linked(name));
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      await telegramApi.sendMessage(chat.id, msg.linkInvalid());
    }
  }

  // ── Queries (only the user's own numbers, and the shared bills they are part of) ──

  async answerQuery(chat: Chat, member: Member, query: Query): Promise<void> {
    const { scope } = member;
    let text: string;
    if (query === "today" || query === "week" || query === "month") {
      const label = { today: "Hoje", week: "Nesta semana", month: "Neste mês" }[query];
      text = msg.earnings(label, await ReportService.quick(scope, query));
    } else if (query === "closing") text = msg.closing(await ReportService.quick(scope, "today"));
    else if (query === "latest") {
      const rows = await AppointmentDao.listLatest(scope, 5);
      text = msg.latest(rows.map((r) => ({ date: dbToCivilDate(r.date), time: r.time, items: r.items, totalCents: r.totalCents, paymentMethod: r.paymentMethod, splitMethod: r.splitMethod, splitCents: r.splitCents, owedCents: r.owedCents, client: r.client })));
    } else if (query === "owe") text = msg.owe((await SharedBillsService.balance(scope)).debts);
    else if (query === "reports") text = msg.reportsLink();
    else if (query === "clients") text = msg.clientsLink();
    else text = msg.help(member.name);
    await telegramApi.sendMessage(chat.id, text);
  }

  // ── Undo (the user's own last action) ──

  async offerUndo(chat: Chat, member: Member): Promise<void> {
    const [last] = await HistoryDao.listMineActive(member.scope, 1);
    if (!last) return void (await telegramApi.sendMessage(chat.id, "Nada para desfazer."));
    await telegramApi.sendMessage(chat.id, `Desfazer isto?\n<b>${msg.esc(last.summary)}</b>`, [[{ text: "↩️ Desfazer", data: `u:${last.id}` }]]);
  }

  // ── Appointment drafts ──

  async startAppointment(chat: Chat, member: Member, start: Pick<AppointmentDraft, "items" | "paymentMethod" | "clientName" | "viaAI" | "askClient">): Promise<void> {
    let draft: AppointmentDraft = { kind: "appointment", ...start, clientName: null, awaiting: null, choices: [] };
    if (start.clientName) draft = await this.withClientName(member.scope, draft, start.clientName);
    if (draft.items.length === 0) draft.choices = await this.topChoices(member.scope);
    const row = await TelegramDao.createDraft(member.userId, draft, expiresAt());
    const view = await this.renderAppointmentFor(member.scope, row.id, draft, await this.services(member.scope));
    await telegramApi.sendMessage(chat.id, view.text, view.buttons);
  }

  /** The services for the buttons: most used by this barber first, then the list order. */
  async topChoices(scope: MemberScope): Promise<string[]> {
    const services = await ServiceDao.list(scope);
    const uses = new Map((await AppointmentService.topServices(scope)).map((t) => [t.serviceId, t.count]));
    return services
      .map((s, position) => ({ id: s.id, position, uses: uses.get(s.id) ?? 0 }))
      .sort((a, b) => b.uses - a.uses || a.position - b.position)
      .slice(0, TOP_SERVICE_BUTTONS)
      .map((s) => s.id);
  }

  /** The barber's clients (most recent visit first), with "Como lembrar". */
  async clients(scope: MemberScope): Promise<ClientRow[]> {
    return (await ClientService.list(scope)).map((c) => ({ id: c.id, name: c.name, number: c.number, note: c.note }));
  }

  /**
   * The clients a typed name points to: every word in the name or "Como
   * lembrar" ("luan gordo" → "Luan · o gordo"); when none, the first word
   * alone ("Luan"). Most recent visit first.
   */
  matchClients(clients: readonly ClientRow[], typed: string): ClientRow[] {
    const words = fold(typed).split(" ").filter(Boolean);
    if (words.length === 0) return [];
    const text = (c: ClientRow) => fold(`${c.name} ${c.note ?? ""}`);
    const all = clients.filter((c) => words.every((w) => text(c).split(" ").some((t) => t.startsWith(w))));
    if (all.length > 0 || words.length === 1) return all;
    const first = words[0] ?? "";
    return clients.filter((c) => fold(c.name).split(" ").some((t) => t.startsWith(first)));
  }

  /** A typed client name: the list of matching clients to choose from, or (none) a new client and its "Como lembrar". */
  async withClientName(scope: MemberScope, draft: AppointmentDraft, name: string): Promise<AppointmentDraft> {
    const matches = this.matchClients(await this.clients(scope), name).slice(0, CLIENT_BUTTONS);
    return { ...draft, clientName: name.trim().slice(0, 60), client: null, newClient: null, clientChoices: matches.map((c) => c.id), awaiting: matches.length > 0 ? null : "note" };
  }

  /** The client line of the summary: chosen, new or none. */
  clientLine(d: AppointmentDraft): string | null {
    if (d.client) return d.client.label;
    if (d.newClient) return `${d.newClient.name} · ${d.newClient.note} (novo)`;
    return null;
  }

  async renderAppointmentFor(scope: MemberScope, id: string, d: AppointmentDraft, services: readonly ServiceOption[]): Promise<{ text: string; buttons: Buttons }> {
    const clients = clientPending(d) ? await this.clients(scope) : [];
    return this.renderAppointment(id, d, services, clients);
  }

  renderAppointment(id: string, d: AppointmentDraft, services: readonly ServiceOption[], clients: readonly ClientRow[] = []): { text: string; buttons: Buttons } {
    if (d.items.length === 0) {
      const byId = new Map(services.map((s) => [s.id, s]));
      const buttons = d.choices.flatMap((serviceId, i) => {
        const s = byId.get(serviceId);
        return s ? [{ text: s.name, data: `svc:${id}:${i}` }] : [];
      });
      if (buttons.length === 0) return { text: "A barbearia ainda não tem serviços. Cadastre a lista no app (Barbearia → Serviços).", buttons: [] };
      return { text: "✂️ Qual serviço?", buttons: [...rows(buttons), [{ text: "Cancelar", data: `no:${id}` }]] };
    }
    const summary = msg.appointmentSummary({ ...d, clientName: this.clientLine(d) });
    const text = d.viaAI ? msg.viaAI(summary) : summary;
    if (d.awaiting === "price") return { text: `${text}\n\n💬 Mande o valor total (ex.: <i>40</i> ou <i>37,50</i>).`, buttons: [[{ text: "Voltar", data: `bk:${id}` }]] };
    if (d.awaiting === "client") return { text: `${text}\n\n👤 Cliente? Mande o nome ou toque em Pular.`, buttons: [[{ text: "Pular", data: `nc:${id}` }, { text: "Voltar", data: `bk:${id}` }]] };
    if (clientPending(d)) {
      const name = d.clientName ?? "";
      const byId = new Map(clients.map((c) => [c.id, c]));
      const listed = (d.clientChoices ?? []).flatMap((cid, i) => {
        const c = byId.get(cid);
        return c ? [{ client: c, i }] : [];
      });
      if (d.awaiting === "note" || listed.length === 0) {
        const namesakes = clients.filter((c) => fold(c.name) === fold(name));
        return {
          text: `${text}\n\n${msg.askNote(name, namesakes.map(clientLabel))}`,
          buttons: [[{ text: "Sem cliente", data: `nc:${id}` }, ...(listed.length > 0 ? [{ text: "Voltar", data: `bk:${id}` }] : [])]],
        };
      }
      return {
        text: `${text}\n\n👤 Qual <b>${msg.esc(name)}</b>?`,
        buttons: [
          ...listed.map(({ client, i }) => [{ text: clientLabel(client).slice(0, 60), data: `cl:${id}:${i}` }]),
          [{ text: `➕ Outro ${name.split(" ")[0] ?? name} (novo)`.slice(0, 60), data: `cn:${id}` }],
          [{ text: "Sem cliente", data: `nc:${id}` }],
        ],
      };
    }
    if (!d.paymentMethod) {
      const pay = PAYMENT_METHODS.map((m) => ({ text: PAYMENT_LABELS[m], data: `pay:${id}:${m}` }));
      return { text: `${text}\n\nComo pagou?`, buttons: [...rows(pay), [{ text: "Cancelar", data: `no:${id}` }]] };
    }
    return {
      text,
      buttons: [
        [
          { text: "✅ Salvar", data: `ok:${id}` },
          { text: "✏️ Editar", data: `ed:${id}` },
        ],
        [{ text: "Cancelar", data: `no:${id}` }],
      ],
    };
  }

  editMenu(id: string, d: AppointmentDraft): { text: string; buttons: Buttons } {
    return {
      text: `${msg.appointmentSummary({ ...d, clientName: this.clientLine(d) })}\n\nO que mudar?`,
      buttons: [
        [
          { text: "Pagamento", data: `ep:${id}` },
          { text: "Valor", data: `ev:${id}` },
        ],
        [
          { text: "Cliente", data: `ec:${id}` },
          { text: "Serviço", data: `es:${id}` },
        ],
        [{ text: "Voltar", data: `bk:${id}` }],
      ],
    };
  }

  /** Text typed after "Valor" or "Cliente". Returns false when the message is something else (the draft stops waiting). */
  async answerAwaiting(chat: Chat, member: Member, text: string, services: readonly ServiceOption[]): Promise<boolean> {
    const row = await TelegramDao.findLatestDraft(member.userId);
    const draft = row?.payload as Draft | undefined;
    if (!row || draft?.kind !== "appointment" || !draft.awaiting) return false;
    const next: AppointmentDraft = { ...draft, awaiting: null };
    let handled = false;
    if (draft.awaiting === "price") {
      const amount = parseAmount(text);
      if (amount !== null && amount > 0) {
        const byId = new Map(services.map((s) => [s.id, s]));
        const listed = draft.items.map((i) => byId.get(i.serviceId) ?? { id: i.serviceId, name: i.name, priceCents: i.priceCents });
        next.items = distribute(listed, amount);
        handled = true;
      }
    } else if (draft.awaiting === "client") {
      if (parseMessage(text, services).type === "unknown" && text.length <= 60 && !text.startsWith("/")) {
        Object.assign(next, await this.withClientName(member.scope, next, text));
        handled = true;
      }
    } else if (looksLikeNote(text, services)) {
      // "Como lembrar" of a new client: never the same as another client's with this name.
      const name = draft.clientName ?? "";
      const taken = (await this.clients(member.scope)).filter((c) => fold(c.name) === fold(name) && c.note && fold(c.note) === fold(text));
      if (taken.length > 0) {
        await telegramApi.sendMessage(chat.id, `Você já tem <b>${msg.esc(clientLabel(taken[0] as ClientRow))}</b>. Mande outro jeito de lembrar deste.`);
        return true;
      }
      next.newClient = { name, note: text.slice(0, 80) };
      handled = true;
    }
    await TelegramDao.updateDraft(member.userId, row.id, next, expiresAt());
    if (!handled) return false;
    const view = await this.renderAppointmentFor(member.scope, row.id, next, services);
    await telegramApi.sendMessage(chat.id, view.text, view.buttons);
    return true;
  }

  // ── Shared bills drafts ──

  async startExpense(chat: Chat, member: Member, parsed: Extract<Parsed, { type: "expense" }>, viaAI: boolean): Promise<void> {
    const { scope } = member;
    const month = localDateTime(scope.timezone).date.slice(0, 7);
    const bills = await SharedBillsService.listBills(scope, month);
    const [bill, ...others] = matchBills(parsed.text, bills);
    if (bill && others.length === 0) {
      if (bill.status === "PAID") {
        const who = bill.payment?.isMe ? "Você" : (bill.payment?.paidByName ?? "Alguém");
        return void (await telegramApi.sendMessage(chat.id, `${msg.esc(who)} já pagou <b>${msg.esc(bill.name)}</b> neste mês.`));
      }
      return this.offerDraft(chat, member, { kind: "bill", billId: bill.id, name: bill.name, amountCents: parsed.amountCents ?? bill.currentAmountCents, month }, viaAI);
    }
    if (parsed.amountCents === null) return void (await telegramApi.sendMessage(chat.id, msg.noBillToPay(true)));
    await this.offerDraft(chat, member, { kind: "expense", description: parsed.description, category: parsed.category, amountCents: parsed.amountCents }, viaAI);
  }

  async offerDraft(chat: Chat, member: Member, draft: ExpenseDraft | BillDraft, viaAI: boolean): Promise<void> {
    const partners = (await SharedBillsService.membersOn(member.scope, localDateTime(member.scope.timezone).date)).length;
    const row = await TelegramDao.createDraft(member.userId, draft, expiresAt());
    const summary = draft.kind === "bill" ? msg.billSummary({ ...draft, partners }) : msg.expenseSummary({ ...draft, partners });
    const text = `${viaAI ? msg.viaAI(summary) : summary}\n\n<i>Vai para as Contas da barbearia e os sócios veem.</i>`;
    await telegramApi.sendMessage(chat.id, text, [
      [
        { text: "✅ Salvar", data: `ok:${row.id}` },
        { text: "Cancelar", data: `no:${row.id}` },
      ],
    ]);
  }

  // ── Buttons ──

  async onButton(query: NonNullable<TelegramUpdate["callback_query"]>): Promise<void> {
    const chatId = query.message?.chat?.id;
    const messageId = query.message?.message_id;
    const [action, id = "", extra = ""] = (query.data ?? "").split(":");
    if (chatId === undefined || messageId === undefined || !action) return void (await telegramApi.answerCallback(query.id));
    const member = await this.memberOf(chatId);
    if (!member) return void (await telegramApi.answerCallback(query.id));
    const edit = (text: string, buttons?: Buttons) => telegramApi.editMessage(chatId, messageId, text, buttons);

    if (action === "u") return this.undoButton(query.id, member, id, edit);

    const row = await TelegramDao.findDraft(member.userId, id);
    if (!row) {
      await telegramApi.answerCallback(query.id);
      return void (await edit(msg.expired()));
    }
    const draft = row.payload as Draft;
    await telegramApi.answerCallback(query.id);

    if (action === "no") {
      if ((await TelegramDao.deleteDraft(member.userId, id)) !== 1) return;
      return void (await edit(draft.kind === "appointment" && draft.items.length === 0 ? "Cancelado." : msg.cancelled(this.summaryOf(draft))));
    }
    if (action === "ok") return this.save(member, id, draft, edit);
    if (draft.kind !== "appointment") return;

    const services = await this.services(member.scope);
    const next: AppointmentDraft = { ...draft, awaiting: null };
    if (action === "svc") {
      const serviceId = draft.choices[Number(extra)];
      const service = services.find((s) => s.id === serviceId);
      if (!service) return;
      next.items = [{ serviceId: service.id, name: service.name, priceCents: service.priceCents }];
    } else if (action === "pay" && (PAYMENT_METHODS as readonly string[]).includes(extra)) {
      next.paymentMethod = extra as PaymentMethod;
      if (draft.askClient && !draft.clientName) next.awaiting = "client";
      next.askClient = false;
    }
    else if (action === "cl") {
      const clientId = draft.clientChoices?.[Number(extra)];
      const client = clientId ? (await this.clients(member.scope)).find((c) => c.id === clientId) : undefined;
      if (!client) return void (await edit(msg.expired()));
      next.client = { id: client.id, label: clientLabel(client) };
      next.clientChoices = [];
    } else if (action === "cn") next.awaiting = "note";
    else if (action === "ep") next.paymentMethod = null;
    else if (action === "ev") next.awaiting = "price";
    else if (action === "ec") next.awaiting = "client";
    else if (action === "nc") Object.assign(next, { clientName: null, client: null, newClient: null, clientChoices: [] });
    else if (action === "es") {
      next.items = [];
      next.choices = await this.topChoices(member.scope);
    } else if (action === "ed") return void (await edit(this.editMenu(id, draft).text, this.editMenu(id, draft).buttons));
    else if (action !== "bk") return;
    if ((await TelegramDao.updateDraft(member.userId, id, next, expiresAt())) !== 1) return void (await edit(msg.expired()));
    const view = await this.renderAppointmentFor(member.scope, id, next, services);
    await edit(view.text, view.buttons);
  }

  summaryOf(draft: Draft): string {
    if (draft.kind === "appointment") return msg.appointmentSummary({ ...draft, clientName: this.clientLine(draft) });
    return this.savedSummary(draft);
  }

  /** "Salvar": the draft's delete decides who saves when the button is tapped twice. */
  async save(member: Member, id: string, draft: Draft, edit: (text: string, buttons?: Buttons) => Promise<unknown>): Promise<void> {
    if (draft.kind === "appointment" && (draft.items.length === 0 || !draft.paymentMethod || clientPending(draft))) return;
    if ((await TelegramDao.deleteDraft(member.userId, id)) !== 1) return;
    const { scope } = member;
    try {
      // A new client is registered first, as its own action (like the app's "Cadastrar cliente").
      let clientId = draft.kind === "appointment" ? (draft.client?.id ?? null) : null;
      if (draft.kind === "appointment" && draft.newClient) {
        const newClient = draft.newClient;
        await this.withHistory(member, async () => {
          clientId = (await ClientService.create(scope, newClient)).id;
        });
      }
      const historyId = await this.withHistory(member, async () => {
        if (draft.kind === "appointment") {
          await AppointmentService.create(scope, {
            items: draft.items.map((i) => ({ serviceId: i.serviceId, priceCents: i.priceCents })),
            paymentMethod: draft.paymentMethod as PaymentMethod,
            ...(clientId ? { clientId } : {}),
            // The bot already asks before saving ("Salvar"); the "parece repetido" check is the app's.
            allowDuplicate: true,
          });
        } else if (draft.kind === "expense") {
          await SharedBillsService.createExpense(scope, { description: draft.description, category: draft.category, amountCents: draft.amountCents });
        } else {
          await SharedBillsService.payBill(scope, draft.billId, { month: draft.month, amountCents: draft.amountCents });
        }
      });
      const summary = draft.kind === "appointment" ? msg.appointmentSummary({ ...draft, clientName: this.clientLine(draft) }) : this.savedSummary(draft);
      await edit(msg.saved(summary), historyId ? [[{ text: "↩️ Desfazer", data: `u:${historyId}` }]] : undefined);
    } catch (error) {
      const reason = errorText(error);
      if (!reason) throw error;
      await edit(`❌ Não salvei: ${msg.esc(reason)}`);
    }
  }

  savedSummary(draft: ExpenseDraft | BillDraft): string {
    return draft.kind === "bill" ? msg.billSummary({ ...draft, partners: 1 }).split("\n")[0] ?? "" : msg.esc(`${draft.description} · ${EXPENSE_CATEGORY_LABELS[draft.category]}`);
  }

  /** Runs a save like a request of the app: its writes become one action in the Histórico. Returns its id. */
  async withHistory(member: Member, fn: () => Promise<void>): Promise<string | null> {
    return runWithHistory(async (context) => {
      await fn();
      return HistoryService.save(scopeOf(context), { userId: member.userId, authorName: member.name, shopId: member.scope.shopId }, changesOf(context));
    });
  }

  async undoButton(callbackId: string, member: Member, historyId: string, edit: (text: string, buttons?: Buttons) => Promise<unknown>): Promise<void> {
    try {
      const { undone } = await HistoryService.undo(member.scope, historyId);
      await telegramApi.answerCallback(callbackId, "Desfeito");
      await edit(msg.undone(undone.map((u) => u.summary).join("; ")));
    } catch (error) {
      const reason = errorText(error);
      if (!reason) throw error;
      await telegramApi.answerCallback(callbackId, reason.slice(0, 190));
    }
  }
}

/**
 * A message typed while the bot waits for "Como lembrar" ("o gordo", "da rua
 * 15"): anything but a command, a question or a new appointment ("corte 30 pix").
 */
function looksLikeNote(text: string, services: readonly ServiceOption[]): boolean {
  if (!text || text.length > 80 || text.startsWith("/")) return false;
  const parsed = parseMessage(text, services);
  if (parsed.type === "query" || parsed.type === "command" || parsed.type === "expense") return false;
  return !(parsed.type === "appointment" && (parsed.amountCents !== null || parsed.paymentMethod !== null));
}

export default new TelegramService();
