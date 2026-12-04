/**
 * Civil-date helpers.
 *
 * Competence dates, due dates and reference dates are *calendar days*, not
 * instants. They are represented as "YYYY-MM-DD" strings in the app and as
 * Postgres `date` in the database, so they never shift with time zones.
 * "Today" is always resolved in the user's time zone (default America/Sao_Paulo).
 */

/** "YYYY-MM-DD" */
export type CivilDate = string;
/** "YYYY-MM" */
export type YearMonth = string;

export const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

const CIVIL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The numbers of "2026-03-04" or "2026-03" (missing parts are NaN). */
function numbersOf(value: string): [number, number, number] {
  const [a, b, c] = value.split("-");
  return [Number(a), Number(b), Number(c)];
}

export function isCivilDate(value: string): boolean {
  const match = CIVIL_DATE_RE.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

export function parseCivilDate(value: CivilDate): { year: number; month: number; day: number } {
  if (!isCivilDate(value)) throw new RangeError(`Invalid civil date: ${value}`);
  const [year, month, day] = numbersOf(value);
  return { year, month, day };
}

export function toCivilDate(year: number, month: number, day: number): CivilDate {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Number of days in a month (month is 1–12). Handles leap years. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Today's calendar date in the given time zone. */
export function todayIn(timeZone = DEFAULT_TIME_ZONE, now = new Date()): CivilDate {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Adds calendar months, clamping the day to the target month's length:
 * 2025-01-31 + 1 month → 2025-02-28. Never "adds 30 days".
 */
export function addMonths(date: CivilDate, months: number): CivilDate {
  const { year, month, day } = parseCivilDate(date);
  const zeroBased = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(zeroBased / 12);
  const targetMonth = (zeroBased - targetYear * 12) + 1;
  return toCivilDate(targetYear, targetMonth, Math.min(day, daysInMonth(targetYear, targetMonth)));
}

export function addDays(date: CivilDate, days: number): CivilDate {
  const { year, month, day } = parseCivilDate(date);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return toCivilDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** The date in a given month with the requested day, clamped (day 31 in Feb → 28/29). */
export function dateInMonth(year: number, month: number, day: number): CivilDate {
  return toCivilDate(year, month, Math.min(day, daysInMonth(year, month)));
}

export function compareCivilDates(a: CivilDate, b: CivilDate): -1 | 0 | 1 {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function yearMonthOf(date: CivilDate): YearMonth {
  return date.slice(0, 7);
}

export function addMonthsToYearMonth(ym: YearMonth, months: number): YearMonth {
  return addMonths(`${ym}-01`, months).slice(0, 7);
}

/** Converts a civil date to the JS Date Prisma expects for a `@db.Date` column. */
export function civilDateToDb(date: CivilDate): Date {
  parseCivilDate(date);
  return new Date(`${date}T00:00:00.000Z`);
}

/** Converts a `@db.Date` value read by Prisma back into a civil date. */
export function dbToCivilDate(date: Date): CivilDate {
  return date.toISOString().slice(0, 10);
}

const YEAR_MONTH_RE = /^(\d{4})-(\d{2})$/;

/** "YYYY-MM" between 2000-01 and 2100-12. */
export function isYearMonth(value: string): boolean {
  const match = YEAR_MONTH_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 2000 && year <= 2100 && month >= 1 && month <= 12;
}

/** Current month ("YYYY-MM") in the given time zone. */
export function currentYearMonth(timeZone = DEFAULT_TIME_ZONE, now = new Date()): YearMonth {
  return todayIn(timeZone, now).slice(0, 7);
}

/** "2025-03" → Date for 2025-03-01 (Prisma `@db.Date`). */
export function yearMonthToDb(ym: YearMonth): Date {
  return civilDateToDb(`${ym}-01`);
}

/** Date from a `@db.Date` month column → "YYYY-MM". */
export function dbToYearMonth(date: Date): YearMonth {
  return dbToCivilDate(date).slice(0, 7);
}

/** Due date of a monthly item: the given day clamped to the month (31 → 28/29/30). */
export function dueDateIn(ym: YearMonth, dayOfMonth: number): CivilDate {
  const [year, month] = numbersOf(ym);
  return dateInMonth(year, month, dayOfMonth);
}

/** Inclusive list of months from `from` to `to`. */
export function monthRange(from: YearMonth, to: YearMonth): YearMonth[] {
  const months: YearMonth[] = [];
  for (let ym = from; ym <= to; ym = addMonthsToYearMonth(ym, 1)) months.push(ym);
  return months;
}

/** Whole months from `a` to `b` ("2026-01" → "2026-03" = 2). */
export function monthsBetween(a: YearMonth, b: YearMonth): number {
  const [ay, am] = numbersOf(a);
  const [by, bm] = numbersOf(b);
  return (by - ay) * 12 + (bm - am);
}
