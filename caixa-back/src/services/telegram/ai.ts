/**
 * Smart reading (optional): when the rules in parser.ts do not understand a
 * message, Claude reads it. It gets only the message and the names of the
 * shop's services — no prices, no totals, nobody else's data — and answers in
 * a fixed shape (structured output). The answer is then checked here: a
 * service that is not on the list is dropped, and nothing is saved without
 * the barber tapping "Salvar".
 *
 * Off without ANTHROPIC_API_KEY, and limited per user per hour.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { env } from "../../config/env.ts";
import RequestCounterDao from "../../daos/RequestCounterDao.ts";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, TELEGRAM_AI_PER_HOUR } from "../../shared/constants.ts";
import logger from "../logger.ts";
import { distribute, guessCategory, normalize, type Parsed, type ServiceOption } from "./parser.ts";

const Reading = z.object({
  kind: z.enum(["appointment", "expense", "other"]),
  /** Appointment: names exactly as in the list. */
  services: z.array(z.string()),
  /** Total charged in cents, or null when the message has no amount. */
  amountCents: z.number().int().nullable(),
  payment: z.enum(PAYMENT_METHODS).nullable(),
  clientName: z.string().nullable(),
  /** Expense: what was bought or paid, short. */
  description: z.string().nullable(),
  category: z.enum(EXPENSE_CATEGORIES).nullable(),
});

export type Reading = z.infer<typeof Reading>;

let client: Anthropic | null = null;

/** The Vercel function has 30 s: one short try, no retries. */
const anthropic = () => (client ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 10_000, maxRetries: 0 }));

/** Tests only: a fake reader instead of the API. */
let fakeReader: ((text: string, services: readonly string[]) => Promise<Reading | null>) | null = null;
export function setAiReader(fn: typeof fakeReader): void {
  fakeReader = fn;
}

export const aiEnabled = (): boolean => Boolean(fakeReader || env.ANTHROPIC_API_KEY);

const PROMPT = (services: readonly string[]) => `Você lê mensagens que um barbeiro manda para o bot do caixa da barbearia, em português do Brasil, às vezes com gírias e erros de digitação.

Serviços da barbearia (use os nomes exatamente assim): ${services.map((s) => `"${s}"`).join(", ")}.

Classifique a mensagem:
- "appointment": ele fez um atendimento. Liste os serviços feitos (só nomes da lista acima; se o serviço dito não corresponde a nenhum, deixe a lista vazia), o valor total cobrado em centavos (null se não disse), a forma de pagamento (PIX, CASH = dinheiro, DEBIT = débito, CREDIT = crédito; null se não disse ou disse só "cartão") e o nome do cliente se disse (senão null).
- "expense": ele pagou uma despesa da barbearia (lâminas, produtos, aluguel, luz…). Dê uma descrição curta (até 40 letras, com inicial maiúscula), o valor em centavos (null se não disse) e a categoria.
- "other": qualquer outra coisa.

Não invente o que não está na mensagem.`;

/** Counts one smart reading for the user in this hour; false when over the limit. */
async function withinLimit(userId: string): Promise<boolean> {
  const hour = new Date();
  hour.setUTCMinutes(0, 0, 0);
  return (await RequestCounterDao.increment(`telegram-ai:${userId}`, hour)) <= TELEGRAM_AI_PER_HOUR;
}

async function callClaude(text: string, services: readonly string[]): Promise<Reading | null> {
  const response = await anthropic().messages.parse({
    model: env.ANTHROPIC_MODEL,
    max_tokens: 2000,
    system: PROMPT(services),
    messages: [{ role: "user", content: text.slice(0, 500) }],
    output_config: { effort: "low", format: zodOutputFormat(Reading) },
  });
  if (response.stop_reason === "refusal") return null;
  return response.parsed_output ?? null;
}

/**
 * What Claude understood, turned into the same shape as the rules' result
 * (and checked against the shop's list). "limit" when the user used up the
 * hour; null when it did not understand either (or is off or failed).
 */
export async function readWithAI(userId: string, text: string, services: readonly ServiceOption[]): Promise<Parsed | "limit" | null> {
  if (!aiEnabled()) return null;
  if (!(await withinLimit(userId))) return "limit";
  let reading: Reading | null;
  try {
    reading = fakeReader ? await fakeReader(text, services.map((s) => s.name)) : await callClaude(text, services.map((s) => s.name));
  } catch (error) {
    logger.warn("Smart reading failed", { error: error instanceof Error ? error.message : String(error) });
    return null;
  }
  return reading ? toParsed(reading, text, services) : null;
}

/** Checks the answer: only listed services, sane amounts, a short client name. */
export function toParsed(reading: Reading, text: string, services: readonly ServiceOption[]): Parsed | null {
  const amount = reading.amountCents !== null && reading.amountCents > 0 && reading.amountCents <= 10_000_000 ? reading.amountCents : null;
  if (reading.kind === "appointment") {
    const byName = new Map(services.map((s) => [normalize(s.name), s]));
    const chosen = reading.services.map((n) => byName.get(normalize(n))).filter((s): s is ServiceOption => s !== undefined);
    if (chosen.length === 0) return { type: "unknown", reason: "no_service" };
    const client = reading.clientName?.trim().slice(0, 60) || null;
    return { type: "appointment", items: distribute(chosen.slice(0, 10), amount), amountCents: amount, paymentMethod: reading.payment, clientName: client, suspect: false };
  }
  if (reading.kind === "expense" && reading.description?.trim()) {
    const description = reading.description.trim().slice(0, 40);
    return { type: "expense", description, category: reading.category ?? guessCategory(description), amountCents: amount, text };
  }
  return null;
}
