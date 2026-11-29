// Days are `YYYY-MM-DD` strings and months are `YYYY-MM`. Both sort correctly
// as plain strings, so comparing them needs no Date objects.

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH = /^(\d{4})-(\d{2})$/;

/** Supplies the current moment. Injected so tests control "today". */
import { getLocale } from './i18n/index.ts';

export type Clock = () => Date;

const pad = (n: number, width: number) => String(n).padStart(width, '0');

/** Returns the number of days in a month, or 0 when the month is invalid. */
export function daysInMonth(month: string): number {
  const m = MONTH.exec(month);
  if (!m) return 0;
  const year = Number(m[1]);
  const mon = Number(m[2]);
  if (year < 1 || mon < 1 || mon > 12) return 0;
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return mon === 2 && leap ? 29 : days[mon - 1];
}

/** Reports whether the text is a valid `YYYY-MM` month. */
export function isMonth(text: string): boolean {
  return daysInMonth(text) > 0;
}

/** Reports whether the text is a real calendar day, zero-padded as `YYYY-MM-DD`. */
export function isDay(text: string): boolean {
  const m = DAY.exec(text);
  if (!m) return false;
  const day = Number(m[3]);
  return day >= 1 && day <= daysInMonth(`${m[1]}-${m[2]}`);
}

/** Returns the `YYYY-MM` month of a valid day. */
export function monthOf(day: string): string {
  return day.slice(0, 7);
}

/** Compares two days or two months; negative when `a` is earlier. */
export function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Today's day in the device's local time. */
export function today(clock: Clock = () => new Date()): string {
  const now = clock();
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`;
}

/** The current month in the device's local time. */
/** The day `delta` days after (or before, when negative) a `YYYY-MM-DD` day. */
export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const moved = new Date(Date.UTC(y, m - 1, d + delta));
  return moved.toISOString().slice(0, 10);
}

/** The local calendar day of an instant (ISO text). */
export function localDay(instant: string): string {
  return today(() => new Date(instant));
}

export function currentMonth(clock: Clock = () => new Date()): string {
  return monthOf(today(clock));
}

/** Moves a month by a number of months, forward or back. Throws on an invalid month. */
export function addMonths(month: string, delta: number): string {
  const m = MONTH.exec(month);
  if (!isMonth(month) || !m) throw new Error(`invalid month: ${month}`);
  const index = Number(m[1]) * 12 + (Number(m[2]) - 1) + delta;
  const year = Math.floor(index / 12);
  return `${pad(year, 4)}-${pad((index % 12) + 1, 2)}`;
}

/** The month before the given one. */
export function previousMonth(month: string): string {
  return addMonths(month, -1);
}

/** The month after the given one. */
export function nextMonth(month: string): string {
  return addMonths(month, 1);
}

const LONG_MONTHS = {
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  pt: [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ],
} as const;

const SHORT_MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  pt: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
} as const;

/** A month for display in the app's language: `2026-03` becomes "March 2026" or "Março 2026". */
export function formatMonth(month: string): string {
  const m = MONTH.exec(month);
  if (!isMonth(month) || !m) throw new Error(`invalid month: ${month}`);
  return `${LONG_MONTHS[getLocale()][Number(m[2]) - 1]} ${Number(m[1])}`;
}

/** A day for display: `2026-03-05` becomes "5 Mar". */
export function formatDay(day: string): string {
  const m = DAY.exec(day);
  if (!isDay(day) || !m) throw new Error(`invalid day: ${day}`);
  return `${Number(m[3])} ${SHORT_MONTHS[getLocale()][Number(m[2]) - 1]}`;
}

/** A day with its year, for display: `2026-12-31` becomes "31 Dec 2026" ("31 Dez 2026" in Portuguese). */
export function formatDayLong(day: string): string {
  return `${formatDay(day)} ${day.slice(0, 4)}`;
}

/** A month for a chart axis, always three letters: `2026-09` becomes "Sep" ("Set" in Portuguese). */
export function formatMonthShort(month: string): string {
  const m = MONTH.exec(month);
  if (!isMonth(month) || !m) throw new Error(`invalid month: ${month}`);
  return SHORT_MONTHS[getLocale()][Number(m[2]) - 1];
}

/** A month with a two-digit year, for a table row: `2025-12` becomes "Dec 25". */
export function formatMonthShortYear(month: string): string {
  return `${formatMonthShort(month)} ${month.slice(2, 4)}`;
}

/** The year of a valid month: `2026-03` gives 2026. */
export function yearOf(month: string): number {
  if (!isMonth(month)) throw new Error(`invalid month: ${month}`);
  return Number(month.slice(0, 4));
}

/** The twelve months of a year, January first. */
export function monthsOfYear(year: number): string[] {
  if (!Number.isInteger(year) || year < 1 || year > 9999) throw new Error(`invalid year: ${year}`);
  return Array.from({ length: 12 }, (_, i) => `${pad(year, 4)}-${pad(i + 1, 2)}`);
}

/** A chart or table label for a period: "Mar" for `2026-03`, "2026" for `2026`. */
export function periodLabel(period: string): string {
  return /^\d{4}$/.test(period) ? period : formatMonthShort(period);
}
