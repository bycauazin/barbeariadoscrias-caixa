/**
 * Money helpers. All amounts are integer cents (BRL). Never use floats for
 * stored or computed money — only convert to a decimal string for display.
 */

/** Largest absolute amount accepted for a single value (R$ 20.000.000,00). Fits a Postgres `integer`. */
export const MAX_CENTS = 2_000_000_000;

/** @param {unknown} value */
export function isValidCents(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && Math.abs(value) <= MAX_CENTS;
}

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats integer cents as BRL, e.g. 123456 → "R$ 1.234,56".
 * @param {number} cents
 * @param {{ signed?: boolean }} [options]
 */
export function formatBRL(cents, options = {}) {
  assertInteger(cents);
  const formatted = brlFormatter.format(cents / 100).replace(/ /g, " ");
  if (options.signed && cents > 0) return `+${formatted}`;
  return formatted;
}

/**
 * Parses a user-typed BRL amount into cents without floating point math.
 * Accepts "1.234,56", "1234,5", "R$ 10", "-3,00", "1234.56" (dot as decimal
 * only when there is no comma and exactly 1–2 trailing digits).
 * @param {string} input
 * @returns {number | null} cents, or null when invalid
 */
export function parseBRLToCents(input) {
  let s = input.trim().replace(/\s| /g, "").replace(/^R\$/i, "");
  let negative = false;
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1).replace(/^R\$/i, "");
  }
  if (s === "") return null;

  let integerPart;
  let fractionPart = "";

  if (s.includes(",")) {
    const [intRaw, frac, ...rest] = s.split(",");
    if (rest.length > 0) return null;
    if (!/^\d{1,3}(\.\d{3})*$|^\d+$/.test(intRaw || "0")) return null;
    integerPart = (intRaw || "0").replace(/\./g, "");
    fractionPart = frac ?? "";
  } else if (/^\d+\.\d{1,2}$/.test(s)) {
    [integerPart, fractionPart] = s.split(".");
  } else if (/^\d{1,3}(\.\d{3})+$|^\d+$/.test(s)) {
    integerPart = s.replace(/\./g, "");
  } else {
    return null;
  }

  if (!/^\d*$/.test(fractionPart) || fractionPart.length > 2) return null;
  const cents = Number(integerPart) * 100 + Number(fractionPart.padEnd(2, "0") || "0");
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS) return null;
  return negative ? -cents : cents;
}

/**
 * Splits a total into `count` installments whose sum is exactly `totalCents`.
 * Like the card issuers do, all leftover cents go to the FIRST installment
 * and the others are equal: 72464 / 12 → [6046, 6038 × 11].
 * @param {number} totalCents
 * @param {number} count
 * @returns {number[]}
 */
export function splitInstallments(totalCents, count) {
  assertInteger(totalCents);
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError("Installment count must be a positive integer");
  }
  const sign = totalCents < 0 ? -1 : 1;
  const abs = Math.abs(totalCents);
  const base = Math.floor(abs / count);
  const remainder = abs - base * count;
  return Array.from({ length: count }, (_, i) => sign * (base + (i === 0 ? remainder : 0)));
}

/** @param {readonly number[]} values */
export function sumCents(values) {
  let total = 0;
  for (const v of values) {
    assertInteger(v);
    total += v;
  }
  return total;
}

/**
 * Percentage (0–100, one decimal) of part over whole; null when whole is 0.
 * @param {number} part
 * @param {number} whole
 */
export function percentOf(part, whole) {
  if (whole === 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

/** @param {number} value */
function assertInteger(value) {
  if (!Number.isSafeInteger(value)) {
    throw new TypeError(`Money values must be integer cents, received ${value}`);
  }
}
