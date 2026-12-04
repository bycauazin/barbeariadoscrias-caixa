/**
 * Pure rules of an appointment and of the day's closing. No database, no
 * clock: "now" comes in as an argument. Money in integer cents.
 */
import { sumCents } from "./moneyUtils.js";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "HH:MM", 00:00 to 23:59. @param {unknown} value */
export function isClockTime(value) {
  return typeof value === "string" && TIME_RE.test(value);
}

/**
 * The civil date and the time "HH:MM" of an instant in a time zone.
 * @returns {{ date: string, time: string }}
 */
export function localDateTime(timeZone, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** Total of an appointment: the sum of the prices charged. @param {{ priceCents: number }[]} items */
export function appointmentTotal(items) {
  if (items.length === 0) throw new RangeError("An appointment has at least one service.");
  return sumCents(items.map((i) => i.priceCents));
}

/**
 * "Fechamento do dia": total, number of appointments and the split by payment
 * method (every method listed, in `methods` order, zero when unused), to
 * check against the drawer and the bank account.
 * @param {{ paymentMethod: string, totalCents: number }[]} appointments
 * @param {readonly string[]} methods
 */
export function dayClosing(appointments, methods) {
  const byMethod = new Map(methods.map((m) => [m, { method: m, totalCents: 0, count: 0 }]));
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
 * @param {{ id: string, position: number }[]} services
 * @param {Map<string, number>} uses serviceId → times used
 */
export function byMostUsed(services, uses) {
  return [...services].sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.position - b.position);
}
