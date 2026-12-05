/**
 * Pure rules of the shop's shared bills ("Splitwise"). No database: the
 * service hands in plain rows. Money in integer cents.
 *
 * Sign convention of a balance: positive = the others owe this partner;
 * negative = this partner owes the others. The balances of a shop always add
 * up to zero.
 */
import { sumCents } from "./moneyUtils.ts";

/**
 * Splits an expense in equal parts among `members` (the partners active on
 * its date). The cents left over stay with whoever paid (fixed rule): the
 * payer's part is the largest. A payer who is not among the members (should
 * not happen: the service checks it) makes this throw.
 *
 *   splitEqually(1001, ["a", "b"], "a") → [{ a, 501 }, { b, 500 }]
 */
export function splitEqually<Id extends string>(amountCents: number, members: readonly Id[], payerId: Id): { userId: Id; shareCents: number }[] {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new RangeError("An expense amount is a positive whole number of cents.");
  const unique = [...new Set(members)];
  if (unique.length === 0) throw new RangeError("An expense is split among at least one partner.");
  if (!unique.includes(payerId)) throw new RangeError("The payer must be one of the partners splitting the expense.");
  const base = Math.floor(amountCents / unique.length);
  const leftover = amountCents - base * unique.length;
  return unique.map((userId) => ({ userId, shareCents: userId === payerId ? base + leftover : base }));
}

export type ExpenseForBalance = { paidById: string | null; amountCents: number; shares: readonly { userId: string | null; shareCents: number }[] };
export type SettlementForBalance = { fromUserId: string | null; toUserId: string | null; amountCents: number };

/**
 * Each partner's balance from the expenses (paid − own part) and the
 * settlements (paid to another → up; received → down). Rows of an account
 * that was deleted (null user) only count for the partners still there.
 * Returns every id the rows touch plus every id in `include` (so the screen
 * lists everybody, quitado or not).
 */
export function netBalances(expenses: readonly ExpenseForBalance[], settlements: readonly SettlementForBalance[], include: readonly string[] = []): Map<string, number> {
  const net = new Map<string, number>(include.map((id) => [id, 0]));
  const add = (id: string | null, cents: number) => {
    if (!id) return;
    net.set(id, (net.get(id) ?? 0) + cents);
  };
  for (const e of expenses) {
    add(e.paidById, e.amountCents);
    for (const s of e.shares) add(s.userId, -s.shareCents);
  }
  for (const s of settlements) {
    add(s.fromUserId, s.amountCents);
    add(s.toUserId, -s.amountCents);
  }
  return net;
}

export type Debt = { from: string; to: string; amountCents: number };

/**
 * Who pays whom, with as few payments as possible (like Splitwise): the
 * largest debtor pays the largest creditor, again and again. With two
 * partners it is simply "B deve X a A". Ties are broken by id, so the answer
 * never changes between two calls. Balances must add up to zero.
 */
export function simplifyDebts(balances: ReadonlyMap<string, number>): Debt[] {
  const entries = [...balances.entries()];
  if (sumCents(entries.map(([, v]) => v)) !== 0) throw new RangeError("Balances of a shop must add up to zero.");
  const byAmount = (a: { id: string; cents: number }, b: { id: string; cents: number }) => b.cents - a.cents || a.id.localeCompare(b.id);
  const creditors = entries.filter(([, v]) => v > 0).map(([id, cents]) => ({ id, cents }));
  const debtors = entries.filter(([, v]) => v < 0).map(([id, cents]) => ({ id, cents: -cents }));
  const debts: Debt[] = [];
  while (creditors.length && debtors.length) {
    creditors.sort(byAmount);
    debtors.sort(byAmount);
    const creditor = creditors[0];
    const debtor = debtors[0];
    if (!creditor || !debtor) break;
    const amountCents = Math.min(creditor.cents, debtor.cents);
    debts.push({ from: debtor.id, to: creditor.id, amountCents });
    creditor.cents -= amountCents;
    debtor.cents -= amountCents;
    if (creditor.cents === 0) creditors.shift();
    if (debtor.cents === 0) debtors.shift();
  }
  return debts;
}

/**
 * Whether a partner was in the shop on a civil date (to split an expense of
 * that day): joined on or before it and had not left before it.
 * `joined`/`left` are civil dates in the shop's time zone.
 */
export function activeOn(date: string, joined: string, left: string | null): boolean {
  return joined <= date && (left === null || left > date);
}
