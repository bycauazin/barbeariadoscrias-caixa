/**
 * Pure rules of a barber's own reports (individual). No database, no clock:
 * the service hands in the barber's own appointments and the dates. Money in
 * integer cents. Nothing here ever sees another partner's rows.
 */
import { isCourtesy, paymentParts, type ReceivedPayment } from "./appointmentUtils.ts";
import { addDays } from "./dateUtils.ts";

/** `paymentMethod` null = cortesia (total 0); `splitMethod`/`splitCents` = the second part of a split payment. */
export type ReportAppointment = {
  date: string;
  time: string;
  paymentMethod: string | null;
  splitMethod?: string | null;
  splitCents?: number | null;
  /** Part left in the Livro da Pimenta (fiado). */
  owedCents?: number | null;
  totalCents: number;
  clientId: string | null;
  items: readonly { serviceId: string | null; name: string; priceCents: number }[];
};

export type Period = { from: string; to: string };

/** Days in a period, both ends included. */
export function periodDays({ from, to }: Period): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

/** The period of the same length right before (for "comparado ao período anterior"). */
export function previousPeriod(period: Period): Period {
  const days = periodDays(period);
  return { from: addDays(period.from, -days), to: addDays(period.from, -1) };
}

/** Preset periods, ending today: hoje, 7 dias (with today), the calendar month so far. */
export function presetPeriod(preset: "today" | "7d" | "month", today: string): Period {
  if (preset === "today") return { from: today, to: today };
  if (preset === "7d") return { from: addDays(today, -6), to: today };
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

/** Average in whole cents (rounded half up), null when nothing to average. */
export function averageCents(totalCents: number, count: number): number | null {
  return count > 0 ? Math.round(totalCents / count) : null;
}

/** Change from `before` to `now` in percent (one decimal), null when there was nothing before. */
export function changePercent(now: number, before: number): number | null {
  if (before === 0) return null;
  return Math.round(((now - before) / before) * 1000) / 10;
}

export type Totals = { revenueCents: number; count: number; courtesyCount: number; averageTicketCents: number | null };

/** Cortesias count as appointments but not in the average ticket (it is the average of what was paid). */
export function totalsOf(appointments: readonly ReportAppointment[]): Totals {
  const revenueCents = appointments.reduce((sum, a) => sum + a.totalCents, 0);
  const courtesyCount = appointments.filter(isCourtesy).length;
  return { revenueCents, count: appointments.length, courtesyCount, averageTicketCents: averageCents(revenueCents, appointments.length - courtesyCount) };
}

/** Revenue and times done per service (by the name charged), most revenue first. */
export function byService(appointments: readonly ReportAppointment[]): { name: string; count: number; revenueCents: number }[] {
  const rows = new Map<string, { name: string; count: number; revenueCents: number }>();
  for (const a of appointments) {
    for (const item of a.items) {
      const key = item.serviceId ?? `name:${item.name}`;
      const row = rows.get(key) ?? { name: item.name, count: 0, revenueCents: 0 };
      row.count += 1;
      row.revenueCents += item.priceCents;
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort((x, y) => y.revenueCents - x.revenueCents || y.count - x.count || x.name.localeCompare(y.name, "pt-BR"));
}

/**
 * Money in per payment method, every method listed (in `methods` order). A
 * split payment counts each part in its method. The fiado part of an
 * appointment is not money in; what clients paid back from the Livro da
 * Pimenta in the period (`received`) is, on the day it was paid.
 */
export function byPayment<M extends string>(appointments: readonly ReportAppointment[], methods: readonly M[], received: readonly ReceivedPayment[] = []): { method: M; count: number; revenueCents: number }[] {
  const rows = new Map(methods.map((method) => [method as string, { method, count: 0, revenueCents: 0 }]));
  const add = (method: string, cents: number) => {
    const row = rows.get(method);
    if (!row) return;
    row.count += 1;
    row.revenueCents += cents;
  };
  for (const a of appointments) for (const part of paymentParts(a)) add(part.method, part.cents);
  for (const r of received) add(r.method, r.amountCents);
  return [...rows.values()];
}

/** Livro da Pimenta in a period: fiado left by the period's appointments and what was paid back in it. */
export function tabMoves(appointments: readonly ReportAppointment[], received: readonly ReceivedPayment[]): { owedCents: number; fiadoCount: number; receivedCents: number } {
  const owed = appointments.filter((a) => (a.owedCents ?? 0) > 0);
  return { owedCents: owed.reduce((sum, a) => sum + (a.owedCents ?? 0), 0), fiadoCount: owed.length, receivedCents: received.reduce((sum, r) => sum + r.amountCents, 0) };
}

/**
 * "Movimento": appointments per weekday (0 = domingo … 6 = sábado) and hour
 * (0–23), as a 7 × 24 grid of counts.
 */
export function weekdayHourGrid(appointments: readonly ReportAppointment[]): number[][] {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const a of appointments) {
    const weekday = new Date(`${a.date}T12:00:00Z`).getUTCDay();
    const hour = Number(a.time.slice(0, 2));
    const row = grid[weekday];
    if (row && hour >= 0 && hour < 24) row[hour] = (row[hour] ?? 0) + 1;
  }
  return grid;
}

/** Revenue per day of the period (every day listed, zero when there was none). */
export function byDay(appointments: readonly ReportAppointment[], period: Period): { date: string; revenueCents: number; count: number }[] {
  const days = new Map<string, { date: string; revenueCents: number; count: number }>();
  for (let d = period.from; d <= period.to; d = addDays(d, 1)) days.set(d, { date: d, revenueCents: 0, count: 0 });
  for (const a of appointments) {
    const day = days.get(a.date);
    if (!day) continue;
    day.revenueCents += a.totalCents;
    day.count += 1;
  }
  return [...days.values()];
}

type ReportClient = { name: string; note: string | null };
type TopClient = ReportClient & { id: string; visits: number; totalCents: number };

/** The barber's best clients in the period: most spent, then most visits. */
export function topClients(appointments: readonly ReportAppointment[], clients: ReadonlyMap<string, ReportClient>, limit = 10): TopClient[] {
  const rows = new Map<string, TopClient>();
  for (const a of appointments) {
    if (!a.clientId) continue;
    const client = clients.get(a.clientId);
    const row = rows.get(a.clientId) ?? { id: a.clientId, name: client?.name ?? "Cliente", note: client?.note ?? null, visits: 0, totalCents: 0 };
    row.visits += 1;
    row.totalCents += a.totalCents;
    rows.set(a.clientId, row);
  }
  return [...rows.values()].sort((x, y) => y.totalCents - x.totalCents || y.visits - x.visits || x.name.localeCompare(y.name, "pt-BR")).slice(0, limit);
}

/**
 * "Clientes sumidos": clients whose last visit was more than `days` days
 * before `today` (and who came at least once). Longest gone first.
 */
export function goneClients<C extends { lastVisit: string | null }>(clients: readonly C[], today: string, days: number): (C & { lastVisit: string; daysAway: number })[] {
  const limit = addDays(today, -days);
  return clients
    .filter((c): c is C & { lastVisit: string } => c.lastVisit !== null && c.lastVisit < limit)
    .map((c) => ({ ...c, daysAway: periodDays({ from: c.lastVisit, to: today }) - 1 }))
    .sort((x, y) => y.daysAway - x.daysAway);
}
