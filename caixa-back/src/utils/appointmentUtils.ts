/**
 * Pure rules of an appointment and of the day's closing. No database, no
 * clock: "now" comes in as an argument. Money in integer cents.
 */
import { PAYMENT_LABELS } from "../shared/constants.ts";
import { formatBRL, sumCents } from "./moneyUtils.ts";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "HH:MM", 00:00 to 23:59. */
export function isClockTime(value: unknown): value is string {
  return typeof value === "string" && TIME_RE.test(value);
}

/** The civil date and the time "HH:MM" of an instant in a time zone. */
export function localDateTime(timeZone: string, now = new Date()): { date: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** Total of an appointment: the sum of the prices charged (0 for a cortesia). */
export function appointmentTotal(items: readonly { priceCents: number }[]): number {
  if (items.length === 0) throw new RangeError("An appointment has at least one service.");
  return sumCents(items.map((i) => i.priceCents));
}

/** How an appointment was paid: one method, a second part (split) or none (cortesia, total 0). */
export type PaidAppointment = { paymentMethod: string | null; splitMethod?: string | null; splitCents?: number | null; totalCents: number };

/**
 * The parts of an appointment's payment: [] for a cortesia, one part, or two
 * when it was split (the second part is `splitCents`, the rest is the main method).
 */
export function paymentParts(a: PaidAppointment): { method: string; cents: number }[] {
  if (!a.paymentMethod) return [];
  if (!a.splitMethod || !a.splitCents) return [{ method: a.paymentMethod, cents: a.totalCents }];
  return [
    { method: a.paymentMethod, cents: a.totalCents - a.splitCents },
    { method: a.splitMethod, cents: a.splitCents },
  ];
}

/**
 * Checks a split payment against the total. Returns the field error message,
 * or null when it is fine (or there is no split).
 */
export function splitError(totalCents: number, paymentMethod: string, split: { method: string; amountCents: number } | null | undefined): string | null {
  if (!split) return null;
  if (split.method === paymentMethod) return "Escolha outra forma para a segunda parte.";
  if (split.amountCents >= totalCents) return "A segunda parte precisa ser menor que o total.";
  return null;
}

/** "Pix", "Pix R$ 20,00 + Dinheiro R$ 15,00" or "Cortesia" (history, bot). */
export function paymentText(a: PaidAppointment): string {
  const parts = paymentParts(a);
  const label = (m: string) => PAYMENT_LABELS[m as keyof typeof PAYMENT_LABELS] ?? m;
  if (parts.length === 0) return "Cortesia";
  if (parts.length === 1) return label(parts[0]?.method ?? "");
  return parts.map((p) => `${label(p.method)} ${formatBRL(p.cents)}`).join(" + ");
}

export type PaymentSlot<M extends string> = { method: M; totalCents: number; count: number };
export type DayClosing<M extends string> = { totalCents: number; count: number; courtesyCount: number; byPayment: PaymentSlot<M>[] };

/**
 * "Fechamento do dia": total, number of appointments and the split by payment
 * method (every method listed, in `methods` order, zero when unused), to
 * check against the drawer and the bank account. A split payment counts each
 * part in its method (and the appointment in both counts); a cortesia counts
 * as an appointment, in `courtesyCount`, with no money.
 */
export function dayClosing<M extends string>(appointments: readonly PaidAppointment[], methods: readonly M[]): DayClosing<M> {
  const byMethod = new Map<string, PaymentSlot<M>>(methods.map((m) => [m, { method: m, totalCents: 0, count: 0 }]));
  let courtesyCount = 0;
  for (const a of appointments) {
    const parts = paymentParts(a);
    if (parts.length === 0) courtesyCount += 1;
    for (const part of parts) {
      const slot = byMethod.get(part.method);
      if (!slot) throw new RangeError(`Unknown payment method: ${part.method}`);
      slot.totalCents += part.cents;
      slot.count += 1;
    }
  }
  return {
    totalCents: sumCents(appointments.map((a) => a.totalCents)),
    count: appointments.length,
    courtesyCount,
    byPayment: [...byMethod.values()],
  };
}

/**
 * Services in "most used first" order: by uses (desc), then the shop's own
 * order. Services never used keep the shop's order after the used ones.
 * `uses`: serviceId → times used.
 */
export function byMostUsed<S extends { id: string; position: number }>(services: readonly S[], uses: ReadonlyMap<string, number>): S[] {
  return [...services].sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.position - b.position);
}
