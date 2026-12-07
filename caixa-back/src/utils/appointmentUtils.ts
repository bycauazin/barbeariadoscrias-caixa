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

/**
 * How an appointment was paid: one method, a second part (split), none
 * (cortesia, total 0) — and `owedCents`, the part left in the "Livro da
 * Pimenta" (fiado). What was paid at the time = total − owed.
 */
export type PaidAppointment = { paymentMethod: string | null; splitMethod?: string | null; splitCents?: number | null; owedCents?: number | null; totalCents: number };

/** What was paid at the time of the appointment (total minus the fiado part). */
export function paidCents(a: PaidAppointment): number {
  return a.totalCents - (a.owedCents ?? 0);
}

/** A free cut (total 0). A fiado in full also has no method, but is not a cortesia. */
export function isCourtesy(a: Pick<PaidAppointment, "totalCents">): boolean {
  return a.totalCents === 0;
}

/**
 * The parts of an appointment's payment at the time: [] for a cortesia or a
 * fiado in full, one part, or two when it was split (the second part is
 * `splitCents`, the rest of what was paid is the main method).
 */
export function paymentParts(a: PaidAppointment): { method: string; cents: number }[] {
  if (!a.paymentMethod) return [];
  const paid = paidCents(a);
  if (!a.splitMethod || !a.splitCents) return [{ method: a.paymentMethod, cents: paid }];
  return [
    { method: a.paymentMethod, cents: paid - a.splitCents },
    { method: a.splitMethod, cents: a.splitCents },
  ];
}

/**
 * Checks a split payment against what was paid at the time. Returns the
 * field error message, or null when it is fine (or there is no split).
 */
export function splitError(paidNowCents: number, paymentMethod: string, split: { method: string; amountCents: number } | null | undefined, withFiado = false): string | null {
  if (!split) return null;
  if (split.method === paymentMethod) return "Escolha outra forma para a segunda parte.";
  if (split.amountCents >= paidNowCents) return withFiado ? "A segunda parte precisa ser menor que o valor pago." : "A segunda parte precisa ser menor que o total.";
  return null;
}

/**
 * "Pix", "Pix R$ 20,00 + Dinheiro R$ 15,00", "Cortesia", "Fiado" or
 * "Pix R$ 20,00 + fiado R$ 15,00" (history, bot).
 */
export function paymentText(a: PaidAppointment): string {
  const parts = paymentParts(a);
  const owed = a.owedCents ?? 0;
  const label = (m: string) => PAYMENT_LABELS[m as keyof typeof PAYMENT_LABELS] ?? m;
  if (isCourtesy(a)) return "Cortesia";
  if (parts.length === 0) return "Fiado";
  const text = parts.length === 1 && owed === 0 ? label(parts[0]?.method ?? "") : parts.map((p) => `${label(p.method)} ${formatBRL(p.cents)}`).join(" + ");
  return owed > 0 ? `${text} + fiado ${formatBRL(owed)}` : text;
}

export type PaymentSlot<M extends string> = { method: M; totalCents: number; count: number };
export type DayClosing<M extends string> = {
  /** Money in on the day: paid at the time + received from the Livro da Pimenta. Matches the drawer and the bank. */
  totalCents: number;
  /** Value of the services done on the day (fiado included). */
  servicesCents: number;
  /** Left in the Livro da Pimenta by the day's appointments. */
  owedCents: number;
  /** Received on the day from the Livro da Pimenta ("Recebi"). */
  receivedCents: number;
  count: number;
  courtesyCount: number;
  fiadoCount: number;
  receivedCount: number;
  byPayment: PaymentSlot<M>[];
};

/** A "Recebi" from the Livro da Pimenta: money in, on its day, in its method. */
export type ReceivedPayment = { method: string; amountCents: number };

/**
 * "Fechamento do dia": the money in by payment method (every method listed,
 * in `methods` order, zero when unused), to check against the drawer and the
 * bank account. A split payment counts each part in its method (and the
 * appointment in both counts); a cortesia counts as an appointment, in
 * `courtesyCount`, with no money. The fiado part of an appointment is not
 * money in; what a client paid back that day (`received`) is.
 */
export function dayClosing<M extends string>(appointments: readonly PaidAppointment[], methods: readonly M[], received: readonly ReceivedPayment[] = []): DayClosing<M> {
  const byMethod = new Map<string, PaymentSlot<M>>(methods.map((m) => [m, { method: m, totalCents: 0, count: 0 }]));
  const slotOf = (method: string) => {
    const slot = byMethod.get(method);
    if (!slot) throw new RangeError(`Unknown payment method: ${method}`);
    return slot;
  };
  let courtesyCount = 0;
  let fiadoCount = 0;
  for (const a of appointments) {
    if (isCourtesy(a)) courtesyCount += 1;
    if ((a.owedCents ?? 0) > 0) fiadoCount += 1;
    for (const part of paymentParts(a)) {
      const slot = slotOf(part.method);
      slot.totalCents += part.cents;
      slot.count += 1;
    }
  }
  for (const r of received) {
    const slot = slotOf(r.method);
    slot.totalCents += r.amountCents;
    slot.count += 1;
  }
  const paidNow = sumCents(appointments.map(paidCents));
  const receivedCents = sumCents(received.map((r) => r.amountCents));
  return {
    totalCents: paidNow + receivedCents,
    servicesCents: sumCents(appointments.map((a) => a.totalCents)),
    owedCents: sumCents(appointments.map((a) => a.owedCents ?? 0)),
    receivedCents,
    count: appointments.length,
    courtesyCount,
    fiadoCount,
    receivedCount: received.length,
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
