/**
 * Texts the bot sends (Telegram HTML). Only the chat's own user's numbers
 * ever go in: the service hands in what that user may see.
 */
import type { ExpenseCategory, PaymentMethod } from "@prisma/client";
import { env } from "../../config/env.ts";
import { EXPENSE_CATEGORY_LABELS, PAYMENT_LABELS } from "../../shared/constants.ts";
import { paymentText } from "../../utils/appointmentUtils.ts";
import { formatBRL } from "../../utils/moneyUtils.ts";

export const esc = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const brDay = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
const link = (path: string) => `${env.APP_ORIGIN}${path}`;

export const APP_NAME = "Barbearia dos Crias";

export const notLinked = () =>
  `👋 Este chat ainda não está ligado a uma conta da <b>${APP_NAME}</b>.\n\nNo app, abra <b>Configurações → Telegram</b> e toque em <b>Conectar Telegram</b>.`;

export const noShop = () => `Sua conta ainda não faz parte de uma barbearia. Entre com o link de convite do seu sócio no app.`;

export const linked = (name: string | undefined) =>
  `✅ Pronto${name ? `, ${esc(name.split(" ")[0] ?? name)}` : ""}! Este chat está ligado à sua conta da <b>${APP_NAME}</b>.\n\n${helpBody()}`;

export const linkInvalid = () => `Esse link de conexão é inválido ou expirou. Gere outro no app, em <b>Configurações → Telegram</b>.`;

export const unlinked = () => `🔌 Chat desconectado. Para ligar de novo, use <b>Configurações → Telegram</b> no app.`;

export const expired = () => `⌛ Esse rascunho expirou ou já foi usado. Mande de novo.`;

export const somethingWrong = () => `Algo deu errado do meu lado 😕 Tente de novo daqui a pouco.`;

/** A new client: how the barber will tell him apart ("o gordo", "da rua 15"), with the namesakes he already has. */
export function askNote(name: string, namesakes: readonly string[]): string {
  const known = namesakes.length > 0 ? `\nVocê já tem: ${namesakes.map((n) => `<b>${esc(n)}</b>`).join(", ")}.` : "";
  return `🆕 Cliente novo: <b>${esc(name)}</b>.${known}\n✍️ Como lembrar dele? Mande, por exemplo: <i>da rua 10</i>, <i>irmão do Ian</i>, <i>o gordo</i>.`;
}

export const aiLimit = () => `Não entendi, e já usei a leitura inteligente muitas vezes nesta hora. Tente com as palavras do exemplo: <i>corte 35 pix</i>.`;

function helpBody(): string {
  return [
    "<b>Lançar atendimento</b> (nada é salvo sem você tocar em Salvar):",
    "• <i>corte disfarçado 35 pix</i>",
    "• <i>corte + barba 50 dinheiro Luan</i> — eu mostro seus Luan para você escolher",
    "• /novo — escolher tudo por botões",
    "",
    "<b>Seu caixa</b> (só os seus números):",
    "• <i>quanto fiz hoje</i> · <i>e na semana</i> · <i>no mês</i>",
    "• <i>fechamento</i> · <i>últimos atendimentos</i> · <i>desfazer</i>",
    "",
    "<b>Contas da barbearia</b>:",
    "• <i>paguei lâminas 32</i> · <i>paguei aluguel</i> · <i>quanto eu devo</i>",
  ].join("\n");
}

export const help = (name: string) => `Oi, ${esc(name.split(" ")[0] ?? name)}! Assim eu entendo:\n\n${helpBody()}`;

export function notUnderstood(reason: "empty" | "no_service" | "unclear"): string {
  if (reason === "no_service") return `Não achei esse serviço na lista da barbearia 🤔\nUse o nome da lista (ex.: <i>corte 35 pix</i>) ou toque em /novo para escolher por botões.`;
  return `Não entendi 🤔 Exemplos: <i>corte 35 pix</i>, <i>quanto fiz hoje</i>, <i>paguei lâminas 32</i>. Ou /ajuda.`;
}

export type AppointmentDraftView = { items: { name: string; priceCents: number }[]; paymentMethod: PaymentMethod | null; clientName: string | null };

export function appointmentSummary(d: AppointmentDraftView): string {
  const total = d.items.reduce((sum, i) => sum + i.priceCents, 0);
  const lines = [`✂️ <b>${esc(d.items.map((i) => i.name).join(" + "))}</b>`];
  if (d.items.length > 1) for (const i of d.items) lines.push(`   ${esc(i.name)}: ${formatBRL(i.priceCents)}`);
  lines.push(`💰 <b>${formatBRL(total)}</b>${d.paymentMethod ? ` · ${PAYMENT_LABELS[d.paymentMethod]}` : ""}`);
  if (d.clientName) lines.push(`👤 ${esc(d.clientName)}`);
  return lines.join("\n");
}

export const viaAI = (text: string) => `${text}\n<i>(entendi com a leitura inteligente — confira)</i>`;

export const saved = (summary: string) => `${summary}\n\n✅ <b>Salvo!</b>`;
export const cancelled = (summary: string) => `<s>${summary}</s>\n\nCancelado.`;
export const undone = (summary: string) => `↩️ Desfeito: ${esc(summary)}`;

export type ExpenseDraftView = { description: string; category: ExpenseCategory; amountCents: number; partners: number };

export function expenseSummary(d: ExpenseDraftView): string {
  const part = d.partners > 1 ? `\n➗ Dividido entre ${d.partners} sócios (partes iguais)` : "";
  return `🧾 <b>${esc(d.description)}</b> · ${EXPENSE_CATEGORY_LABELS[d.category]}\n💰 <b>${formatBRL(d.amountCents)}</b> pago por você${part}`;
}

export function billSummary(d: { name: string; amountCents: number; month: string; partners: number }): string {
  const part = d.partners > 1 ? `\n➗ Dividido entre ${d.partners} sócios` : "";
  return `🏠 Pagar a conta fixa <b>${esc(d.name)}</b> de ${d.month.slice(5, 7)}/${d.month.slice(0, 4)}\n💰 <b>${formatBRL(d.amountCents)}</b> pago por você${part}`;
}

type Totals = {
  revenueCents: number;
  count: number;
  byPayment: { method: PaymentMethod; revenueCents: number; count: number }[];
  fiado?: { owedCents: number; fiadoCount: number; receivedCents: number };
};

/** Livro da Pimenta lines: fiado left and paid back in the period (nothing when there was none). */
const fiadoLines = (t: Totals) => {
  const lines: string[] = [];
  if (t.fiado && t.fiado.owedCents > 0) lines.push(`   🌶️ Ficou no fiado: ${formatBRL(t.fiado.owedCents)} (${t.fiado.fiadoCount})`);
  if (t.fiado && t.fiado.receivedCents > 0) lines.push(`   🌶️ Recebido do fiado: ${formatBRL(t.fiado.receivedCents)}`);
  return lines.join("\n");
};

const paymentLines = (t: Totals) =>
  t.byPayment
    .filter((p) => p.count > 0)
    .map((p) => `   ${PAYMENT_LABELS[p.method]}: ${formatBRL(p.revenueCents)} (${p.count})`)
    .join("\n");

export function earnings(label: string, t: Totals): string {
  if (t.count === 0) return `📊 ${label}: nenhum atendimento ainda.`;
  const lines = [`📊 ${label}: <b>${formatBRL(t.revenueCents)}</b> em ${t.count} ${t.count === 1 ? "atendimento" : "atendimentos"}`];
  const pay = paymentLines(t);
  if (pay) lines.push(pay);
  const fiado = fiadoLines(t);
  if (fiado) lines.push(fiado);
  return lines.join("\n");
}

/** Money in today (paid at the time + received from the Livro da Pimenta), by method, to check against the drawer. */
export function closing(t: Totals): string {
  if (t.count === 0 && !t.fiado?.receivedCents) return `🧮 Fechamento de hoje: nenhum atendimento.`;
  const moneyIn = t.byPayment.reduce((sum, p) => sum + p.revenueCents, 0);
  const fiado = fiadoLines(t);
  return `🧮 <b>Fechamento de hoje</b>: ${formatBRL(moneyIn)} entrou · ${t.count} ${t.count === 1 ? "atendimento" : "atendimentos"}\n${paymentLines(t)}${fiado ? `\n${fiado}` : ""}\n\n<i>Confira com a gaveta (dinheiro) e com a conta (Pix e cartões).</i>`;
}

export function latest(rows: { date: string; time: string; items: { name: string }[]; totalCents: number; paymentMethod: PaymentMethod | null; splitMethod?: PaymentMethod | null; splitCents?: number | null; owedCents?: number | null; client: { name: string; note?: string | null } | null }[]): string {
  if (rows.length === 0) return "Você ainda não lançou nenhum atendimento.";
  const lines = rows.map((r) => `• ${brDay(r.date)} ${r.time} · ${esc(r.items.map((i) => i.name).join(" + "))} · ${r.totalCents > 0 ? `${formatBRL(r.totalCents)} · ${paymentText(r)}` : "cortesia"}${r.client ? ` · ${esc(r.client.note ? `${r.client.name} (${r.client.note})` : r.client.name)}` : ""}`);
  return `🕘 <b>Seus últimos atendimentos</b>\n${lines.join("\n")}`;
}

export function owe(debts: { from: { name: string; isMe: boolean }; to: { name: string; isMe: boolean }; amountCents: number }[]): string {
  const mine = debts.filter((d) => d.from.isMe || d.to.isMe);
  if (mine.length === 0) return `🤝 Tudo acertado: você não deve nada e ninguém te deve.\n${link("/contas")}`;
  const lines = mine.map((d) => (d.from.isMe ? `• Você deve <b>${formatBRL(d.amountCents)}</b> a ${esc(d.to.name)}` : `• ${esc(d.from.name)} te deve <b>${formatBRL(d.amountCents)}</b>`));
  return `🤝 <b>Contas da barbearia</b>\n${lines.join("\n")}\n\nAcertos e detalhes: ${link("/contas")}`;
}

export const reportsLink = () => `📈 Relatórios (filtros, gráficos, lucro e comparação) ficam no app:\n${link("/relatorios")}`;
export const clientsLink = () => `👥 Seus clientes (visitas, gasto, sumidos) ficam no app:\n${link("/clientes")}`;

export const noBillToPay = (amountMissing: boolean) =>
  amountMissing ? `Quanto foi? Mande com o valor, ex.: <i>paguei lâminas 32</i>.` : "";
