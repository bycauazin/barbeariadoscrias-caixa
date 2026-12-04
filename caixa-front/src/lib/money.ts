/**
 * Money is integer cents everywhere. These helpers only format for display
 * and convert what the user types; calculations happen in caixa-back.
 */

import { valuesHidden } from "./privacy";

export const MAX_CENTS = 2_000_000_000;

/** What an amount looks like while values are hidden (privacy mode). */
export const HIDDEN_AMOUNT = "R$ ••••";

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactBrl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** 123456 → "R$ 1.234,56" ("R$ ••••" while values are hidden, unless reveal) */
export function formatBRL(cents: number, { signed = false, reveal = false } = {}): string {
  if (!Number.isSafeInteger(cents)) return "—";
  if (valuesHidden() && !reveal) return HIDDEN_AMOUNT;
  const text = brl.format(cents / 100).replace(/ /g, " ");
  return signed && cents > 0 ? `+${text}` : text;
}

/** 12345600 → "R$ 123,5 mil" — for chart axes only. */
export function formatBRLCompact(cents: number): string {
  if (valuesHidden()) return "••••";
  return compactBrl.format(cents / 100).replace(/ /g, " ");
}

/**
 * Turns the digits typed in a money input into cents ("cash register" style:
 * typing 1, 2, 3, 4 gives 0,01 → 0,12 → 1,23 → 12,34).
 */
export function digitsToCents(raw: string): number {
  const digits = raw.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12);
  const cents = digits === "" ? 0 : Number(digits);
  return Math.min(cents, MAX_CENTS);
}

/** 123456 → "1.234,56" (no currency symbol, unsigned) */
export function formatCentsInput(cents: number): string {
  const abs = Math.abs(cents);
  const integer = Math.floor(abs / 100).toLocaleString("pt-BR");
  return `${integer},${String(abs % 100).padStart(2, "0")}`;
}
