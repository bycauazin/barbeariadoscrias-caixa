/**
 * Pure rules of the "Livro da Pimenta" (a barber's fiado book). No database,
 * no clock. Money in integer cents; dates are civil "YYYY-MM-DD".
 *
 * A client's balance = fiado left by appointments + debts written straight in
 * the book − what they paid back. It is never negative (the service refuses a
 * payment above it, and an edit that would make it so).
 */

export type TabSum = { clientId: string; cents: number; date: string | null };

export type TabBalance = {
  clientId: string;
  /** Everything ever written for the client (appointments' fiado + entries). */
  chargedCents: number;
  /** Everything paid back. */
  paidCents: number;
  balanceCents: number;
  /** Oldest debt written. */
  since: string | null;
  /** Last payment received. */
  lastPaymentDate: string | null;
};

const earliest = (a: string | null, b: string | null) => (a && b ? (a < b ? a : b) : (a ?? b));
const latest = (a: string | null, b: string | null) => (a && b ? (a > b ? a : b) : (a ?? b));

/** Balance per client from the three sums (any client missing from a list has 0 there). */
export function tabBalances(owed: readonly TabSum[], entries: readonly TabSum[], payments: readonly TabSum[]): Map<string, TabBalance> {
  const out = new Map<string, TabBalance>();
  const slot = (clientId: string) => {
    let row = out.get(clientId);
    if (!row) {
      row = { clientId, chargedCents: 0, paidCents: 0, balanceCents: 0, since: null, lastPaymentDate: null };
      out.set(clientId, row);
    }
    return row;
  };
  for (const s of [...owed, ...entries]) {
    const row = slot(s.clientId);
    row.chargedCents += s.cents;
    row.since = earliest(row.since, s.date);
  }
  for (const s of payments) {
    const row = slot(s.clientId);
    row.paidCents += s.cents;
    row.lastPaymentDate = latest(row.lastPaymentDate, s.date);
  }
  for (const row of out.values()) row.balanceCents = row.chargedCents - row.paidCents;
  return out;
}

/** Clients who still owe, most owed first (then the oldest debt first). */
export function openTabs<T extends Pick<TabBalance, "balanceCents" | "since">>(balances: Iterable<T>): T[] {
  return [...balances].filter((b) => b.balanceCents > 0).sort((a, b) => b.balanceCents - a.balanceCents || (a.since ?? "").localeCompare(b.since ?? ""));
}
