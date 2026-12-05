/**
 * Rules that read a message sent to the bot. Pure: the service hands in the
 * shop's service list (names and list prices) and the fixed bills' names; no
 * database, no clock. Whatever this returns is only a draft: nothing is saved
 * until the barber taps "Salvar".
 */
import type { ExpenseCategory, PaymentMethod } from "@prisma/client";
import { parseBRLToCents } from "../../utils/moneyUtils.ts";

export type ServiceOption = { id: string; name: string; priceCents: number };

export type Query = "today" | "week" | "month" | "closing" | "latest" | "owe" | "reports" | "clients" | "help";

export type Parsed =
  | { type: "query"; query: Query }
  | { type: "command"; command: "novo" | "desconectar" | "undo" | "start" }
  | { type: "appointment"; items: { serviceId: string; name: string; priceCents: number }[]; amountCents: number | null; paymentMethod: PaymentMethod | null; clientName: string | null; suspect: boolean }
  | { type: "expense"; description: string; category: ExpenseCategory; amountCents: number | null; text: string }
  | { type: "unknown"; reason: "empty" | "no_service" | "unclear" };

/** Lower case, no accents, single spaces: "Corte  Disfarçado" → "corte disfarcado". */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+,.$/\s]/gu, " ")
    .replace(/\+/g, " + ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Edit distance (typos: "disfarsado", "sobrancelia"). */
export function distance(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0] ?? 0;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = prev[j] ?? 0;
      prev[j] = Math.min((prev[j] ?? 0) + 1, (prev[j - 1] ?? 0) + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = temp;
    }
  }
  return prev[b.length] ?? 0;
}

/** Ways barbers say the same word. Applied to the message and to the service names. */
const ALIASES: Record<string, string> = {
  degrade: "disfarcado",
  degradee: "disfarcado",
  disfarce: "disfarcado",
  fade: "disfarcado",
  sobrancelhas: "sobrancelha",
  sobran: "sobrancelha",
  reflexos: "reflexo",
  luzes: "reflexo",
  nevou: "platinado",
  pigmento: "pigmentacao",
  pezim: "pezinho",
  pe: "pezinho",
  barbas: "barba",
  cabelo: "corte",
};

const alias = (word: string) => ALIASES[word] ?? word;

/** Two words match: same, or a small typo in a long enough word. */
function sameWord(typed: string, name: string): boolean {
  if (typed === name) return true;
  if (name.length >= 7) return distance(typed, name) <= 2;
  if (name.length >= 4) return distance(typed, name) <= 1;
  return false;
}

/** Words that join services ("corte + barba", "corte e barba", "corte com barba"). */
const CONNECTORS = new Set(["+", "e", "com", "mais", "c", "c/"]);

const PAYMENT_WORDS: Record<string, PaymentMethod> = {
  pix: "PIX",
  dinheiro: "CASH",
  especie: "CASH",
  cash: "CASH",
  din: "CASH",
  grana: "CASH",
  debito: "DEBIT",
  credito: "CREDIT",
};

const nameTokens = (name: string) =>
  normalize(name)
    .split(" ")
    .map(alias)
    .filter((w) => !CONNECTORS.has(w));

/** "35", "35,50", "r$35", "35 reais", "R$ 1.200" → cents. */
function amountOf(word: string): number | null {
  const cleaned = word.replace(/^r\$/, "").replace(/(reais|conto|contos|pila)$/, "");
  if (!/^\d/.test(cleaned)) return null;
  const cents = parseBRLToCents(cleaned);
  return cents !== null && cents > 0 ? cents : null;
}

const capitalize = (text: string) => text.replace(/(^|\s)(\p{L})/gu, (_, space: string, letter: string) => space + letter.toUpperCase());

const QUERIES: { query: Query; re: RegExp }[] = [
  { query: "help", re: /^\/?(ajuda|help|comandos|oi|ola|menu)\b/ },
  { query: "closing", re: /\b(fechamento|fechar o caixa|fecha o caixa|caixa do dia|caixa de hoje)\b/ },
  { query: "latest", re: /\b(ultimos|ultimo atendimento|ultimos atendimentos|o que eu fiz|o que lancei)\b/ },
  { query: "owe", re: /\b(quanto (eu )?devo|quem deve|me devem|te devo|saldo (com|entre|da barbearia|dos socios)|acerto|devendo)\b/ },
  { query: "reports", re: /\b(relatorio|relatorios|grafico|graficos|ticket medio|lucro)\b/ },
  { query: "clients", re: /\b(clientes|sumidos|cliente sumido)\b/ },
];

const PERIOD_ONLY: { query: Query; re: RegExp }[] = [
  { query: "week", re: /^(e )?(na |nessa |esta |essa |da )?semana\??$/ },
  { query: "month", re: /^(e )?(no |nesse |este |esse |do )?mes\??$/ },
  { query: "today", re: /^(e )?hoje\??$/ },
];

/** "quanto fiz hoje / na semana / no mês". */
function earningsQuery(t: string): Query | null {
  if (!/\b(quanto|qto|qnt|qnto|quantos)\b/.test(t) && !/\b(faturamento|faturei)\b/.test(t)) return null;
  if (!/\b(fiz|faturei|ganhei|tirei|entrou|fature|faturamento|atendi|atendimentos|cortes)\b/.test(t)) return null;
  if (/\bsemana\b/.test(t)) return "week";
  if (/\bmes\b/.test(t)) return "month";
  return "today";
}

/** Words that open a shared-bill message ("paguei lâminas 32", "comprei gilete 15"). */
const EXPENSE_START = /^(paguei|comprei|gastei|pago|compramos|paguei a|paguei o)\b\s*/;

const CATEGORY_WORDS: { category: ExpenseCategory; re: RegExp }[] = [
  { category: "RENT", re: /\b(aluguel|aluguer)\b/ },
  { category: "BLADES", re: /\b(lamina|laminas|gilete|giletes|navalha|navalhete|descartave|descartaveis|toalha|toalhas|papel)\b/ },
  { category: "PRODUCTS", re: /\b(pomada|pomadas|produto|produtos|shampoo|gel|po|cera|oleo|balm|tinta|descolorante|creme)\b/ },
  { category: "ELECTRICITY", re: /\b(luz|energia|eletrica)\b/ },
  { category: "WATER", re: /\b(agua|saneamento)\b/ },
  { category: "INTERNET", re: /\b(internet|wifi|wi fi|net)\b/ },
  { category: "CLEANING", re: /\b(limpeza|faxina|detergente|desinfetante|alcool)\b/ },
  { category: "MAINTENANCE", re: /\b(manutencao|conserto|maquina|maquininha|cadeira|reparo|pintura|lampada)\b/ },
];

/** The category a description suggests (OTHER when nothing fits). */
export function guessCategory(text: string): ExpenseCategory {
  const t = normalize(text);
  return CATEGORY_WORDS.find((c) => c.re.test(t))?.category ?? "OTHER";
}

/**
 * Reads a message. Order: commands, quick questions, shared bills
 * ("paguei…"), then an appointment ("corte disfarçado 35 pix João").
 */
export function parseMessage(text: string, services: readonly ServiceOption[]): Parsed {
  const raw = text.trim();
  if (!raw) return { type: "unknown", reason: "empty" };
  const t = normalize(raw.replace(/^\/(\w+)@\w+/, "/$1"));

  if (/^\/start\b/.test(t)) return { type: "command", command: "start" };
  if (/^\/(novo|lancar|lançar)\b/.test(t) || /^(novo|lancar|novo atendimento)$/.test(t)) return { type: "command", command: "novo" };
  if (/^\/desconectar\b/.test(t)) return { type: "command", command: "desconectar" };
  if (/^\/?(desfazer|desfaz|desfaca|apaga o ultimo|apagar o ultimo|cancela o ultimo)\b/.test(t)) return { type: "command", command: "undo" };
  if (/^\/hoje\b/.test(t)) return { type: "query", query: "today" };
  if (/^\/semana\b/.test(t)) return { type: "query", query: "week" };
  if (/^\/mes\b/.test(t)) return { type: "query", query: "month" };
  if (/^\/fechamento\b/.test(t)) return { type: "query", query: "closing" };
  if (/^\/devo\b/.test(t)) return { type: "query", query: "owe" };

  for (const p of PERIOD_ONLY) if (p.re.test(t)) return { type: "query", query: p.query };
  const earnings = earningsQuery(t);
  if (earnings) return { type: "query", query: earnings };
  for (const q of QUERIES) if (q.re.test(t)) return { type: "query", query: q.query };

  if (EXPENSE_START.test(t)) {
    const rest = t.replace(EXPENSE_START, "");
    const words = rest.split(" ").filter(Boolean);
    let amountCents: number | null = null;
    const described: string[] = [];
    for (const word of words) {
      const cents = amountCount(word, amountCents);
      if (cents !== null) amountCents = cents;
      else if (!/^(de|do|da|o|a|os|as|r\$|reais|no|na|pra|para)$/.test(word)) described.push(word);
    }
    // The description keeps the barber's own words (accents and all), without the amount.
    const original = raw.replace(/^\/?\S+\s*/, "").replace(/(r\$\s*)?\d[\d.,]*\s*(reais|conto|contos|pila)?/gi, "").replace(/^(de|do|da|o|a|os|as)\s+/i, "").trim();
    const description = capitalize((original || described.join(" ")).slice(0, 80).trim());
    if (!description) return { type: "unknown", reason: "unclear" };
    return { type: "expense", description, category: guessCategory(description), amountCents, text: raw };
  }

  return parseAppointment(raw, services);
}

/** The first amount in a message; later numbers are left alone. */
function amountCount(word: string, current: number | null): number | null {
  if (current !== null) return null;
  return amountOf(word);
}

/** "corte disfarçado 35 pix João", "corte + barba 50 dinheiro", "platinado 120 crédito". */
function parseAppointment(raw: string, services: readonly ServiceOption[]): Parsed {
  const catalog = services.map((s) => ({ ...s, tokens: nameTokens(s.name) })).filter((s) => s.tokens.length > 0);
  // Each normalized word with the word as typed (the client's name keeps its accents).
  const tokens = raw.split(/\s+/).flatMap((original) => normalize(original).split(" ").filter(Boolean).map((word) => ({ word, original })));
  let amountCents: number | null = null;
  let paymentMethod: PaymentMethod | null = null;

  // Words kept for service matching, with how they were typed (the client's name keeps its accents).
  const content: { word: string; original: string }[] = [];
  for (const { word, original } of tokens) {
    const cents: number | null = amountCents === null ? amountOf(word) : null;
    if (cents !== null) {
      amountCents = cents;
      continue;
    }
    const pay = PAYMENT_WORDS[word];
    if (pay) {
      paymentMethod ??= pay;
      continue;
    }
    if (word === "cartao") continue; // "cartão" alone: debit or credit? asked with buttons
    if (CONNECTORS.has(word) || /^(r\$|reais|no|na|de|do|da|cliente|pro|pra|para|o|a)$/.test(word)) continue;
    content.push({ word: alias(word), original });
  }

  const items: ServiceOption[] = [];
  const leftover: { original: string; at: number }[] = [];
  let lastServiceAt = -1;
  for (let i = 0; i < content.length; ) {
    let best: { service: (typeof catalog)[number]; length: number } | null = null;
    for (const service of catalog) {
      const n = service.tokens.length;
      if (i + n > content.length) continue;
      const fits = service.tokens.every((tok, k) => sameWord(content[i + k]?.word ?? "", tok));
      if (fits && (!best || n > best.length)) best = { service, length: n };
    }
    if (!best) {
      // "disfarçado" or "degradê" alone: the one service whose distinctive word it is ("Corte disfarçado").
      const word = content[i]?.word ?? "";
      const owners = catalog.filter((svc) => svc.tokens.some((tok) => tok !== "corte" && tok.length >= 4 && sameWord(word, tok)));
      const only = owners[0];
      if (owners.length === 1 && only) best = { service: only, length: 1 };
    }
    if (best) {
      items.push(best.service);
      lastServiceAt = i + best.length - 1;
      i += best.length;
    } else {
      leftover.push({ original: content[i]?.original ?? "", at: i });
      i += 1;
    }
  }

  if (items.length === 0) return { type: "unknown", reason: amountCents !== null || paymentMethod ? "no_service" : "unclear" };

  // Words before or between the services were not understood (the AI may read them); words after: the client.
  const after = leftover.filter((l) => l.at > lastServiceAt);
  const suspect = leftover.some((l) => l.at < lastServiceAt) || after.length > 3;
  const name = after.map((w) => w.original.replace(/[^\p{L}\p{N}'-]/gu, "")).filter(Boolean).join(" ");
  const clientName = name ? capitalize(name).slice(0, 60) : null;

  return { type: "appointment", items: distribute(items, amountCents), amountCents, paymentMethod, clientName, suspect };
}

/**
 * The prices of the items. No amount typed: the list prices. One service: the
 * amount. Several: the others keep their list price and the first gets the
 * rest; when that is not positive, the amount is split evenly (extra cents on
 * the first). The total is always the amount typed.
 */
export function distribute(items: readonly ServiceOption[], amountCents: number | null): { serviceId: string; name: string; priceCents: number }[] {
  const base = items.map((s) => ({ serviceId: s.id, name: s.name, priceCents: s.priceCents }));
  if (amountCents === null || base.length === 0) return base;
  if (base.length === 1) return base.map((i) => ({ ...i, priceCents: amountCents }));
  const others = base.slice(1).reduce((sum, i) => sum + i.priceCents, 0);
  if (amountCents - others > 0) return base.map((i, k) => (k === 0 ? { ...i, priceCents: amountCents - others } : i));
  const each = Math.floor(amountCents / base.length);
  if (each <= 0) return base;
  const extra = amountCents - each * base.length;
  return base.map((i, k) => ({ ...i, priceCents: each + (k === 0 ? extra : 0) }));
}

/** Fixed bills whose name the text mentions ("paguei aluguel" → "Aluguel"). Best match first. */
export function matchBills<B extends { name: string }>(text: string, bills: readonly B[]): B[] {
  const words = normalize(text).split(" ").map(alias);
  const scored = bills
    .map((bill) => {
      const tokens = nameTokens(bill.name).filter((w) => w.length >= 3);
      const hits = tokens.filter((tok) => words.some((w) => sameWord(w, tok))).length;
      return { bill, score: tokens.length ? hits / tokens.length : 0 };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  const top = scored[0]?.score ?? 0;
  return scored.filter((s) => s.score === top).map((s) => s.bill);
}

/** A typed amount when waiting for one ("40", "r$ 40,00"). */
export function parseAmount(text: string): number | null {
  const words = normalize(text).split(" ").filter(Boolean);
  if (words.length > 3) return null;
  for (const w of words) {
    const cents = amountOf(w);
    if (cents !== null) return cents;
  }
  return null;
}
