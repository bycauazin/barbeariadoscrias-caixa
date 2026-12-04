/**
 * Pure rules of an appointment and of the day's closing. No database, no
 * clock: "now" comes in as an argument. Money in integer cents.
 */
import { sumCents } from "./moneyUtils.ts";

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

/** Total of an appointment: the sum of the prices charged. */
export function appointmentTotal(items: readonly { priceCents: number }[]): number {
  if (items.length === 0) throw new RangeError("An appointment has at least one service.");
  return sumCents(items.map((i) => i.priceCents));
}

export type PaymentSlot<M extends string> = { method: M; totalCents: number; count: number };
export type DayClosing<M extends string> = { totalCents: number; count: number; byPayment: PaymentSlot<M>[] };

/**
 * "Fechamento do dia": total, number of appointments and the split by payment
 * method (every method listed, in `methods` order, zero when unused), to
 * check against the drawer and the bank account.
 */
export function dayClosing<M extends string>(appointments: readonly { paymentMethod: string; totalCents: number }[], methods: readonly M[]): DayClosing<M> {
  const byMethod = new Map<string, PaymentSlot<M>>(methods.map((m) => [m, { method: m, totalCents: 0, count: 0 }]));
  for (const a of appointments) {
    const slot = byMethod.get(a.paymentMethod);
    if (!slot) throw new RangeError(`Unknown payment method: ${a.paymentMethod}`);
    slot.totalCents += a.totalCents;
    slot.count += 1;
  }
  return {
    totalCents: sumCents(appointments.map((a) => a.totalCents)),
    count: appointments.length,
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
