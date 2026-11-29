// The dates of recurring movements (docs/design/cashflow.md, "Recurring movements").
// Pure: it works out which dates are due and never touches storage or the clock.
import { addMonths, compare, daysInMonth, isDay, monthOf } from './date.ts';

/** How often a recurring movement repeats. */
export type Frequency = 'monthly' | 'yearly';

/** The most movements created for one recurring movement in one run. */
export const MAX_PER_RUN = 36;

export function isFrequency(value: string): value is Frequency {
  return value === 'monthly' || value === 'yearly';
}

/**
 * The date after `date` in the schedule that starts on `anchor`. The day of the
 * anchor is always the one wanted and is cut to the last day of a shorter month
 * (the 31st gives the 30th in April), so the day never drifts: 31 Jan, 28 Feb,
 * 31 Mar. A yearly movement keeps the anchor's month. Throws on an invalid day.
 */
export function nextDate(frequency: Frequency, anchor: string, date: string): string {
  if (!isDay(anchor)) throw new Error(`invalid day: ${anchor}`);
  if (!isDay(date)) throw new Error(`invalid day: ${date}`);
  const month = addMonths(monthOf(date), frequency === 'monthly' ? 1 : 12);
  const day = Math.min(Number(anchor.slice(8)), daysInMonth(month));
  return `${month}-${String(day).padStart(2, '0')}`;
}

/**
 * The first date of the schedule that starts on `anchor` that is `from` or
 * later (the anchor itself when it is not before `from`). Used when a recurring
 * movement is edited, so a new schedule never goes back and recreates dates.
 */
export function firstOnOrAfter(frequency: Frequency, anchor: string, from: string): string {
  if (!isDay(anchor)) throw new Error(`invalid day: ${anchor}`);
  if (!isDay(from)) throw new Error(`invalid day: ${from}`);
  let date = anchor;
  while (compare(date, from) < 0) date = nextDate(frequency, anchor, date);
  return date;
}

/**
 * The next due date after a recurring movement's schedule was edited. Dates already
 * handled are never recreated, but a date of the new schedule between the last handled
 * one and the old next date still counts: moving the 5th to the 15th, once this month's
 * 5th was created, makes the 15th of this month due, not next month's.
 */
export function nextDueAfterEdit(
  old: { frequency: Frequency; startDate: string; nextDue: string },
  next: { frequency: Frequency; startDate: string },
  today: string,
  from: string = old.nextDue,
): string {
  let handled: string | null = null;
  for (
    let d = old.startDate;
    compare(d, old.nextDue) < 0;
    d = nextDate(old.frequency, old.startDate, d)
  )
    handled = d;
  // Resuming after a pause starts at `from` (today); otherwise nothing is recreated that
  // was handled or is already past, but a date from today on still counts.
  if (compare(from, old.nextDue) !== 0 || handled === null)
    return firstOnOrAfter(next.frequency, next.startDate, from);
  const floor = compare(today, old.nextDue) < 0 ? today : old.nextDue;
  let date = firstOnOrAfter(next.frequency, next.startDate, floor);
  while (compare(date, handled) <= 0) date = nextDate(next.frequency, next.startDate, date);
  return date;
}

/** What a run creates: the dates, and the date the recurring movement is due next. */
export interface Due {
  dates: string[];
  nextDue: string;
}

/**
 * The dates up to and including `today` that are still to be created, starting
 * at `nextDue`, at most `max` of them. `nextDue` in the result is the first date
 * after those (still in the future, or the first one left when `max` was
 * reached). Nothing is due before `nextDue`, so a date that was created and
 * then deleted is never created again.
 */
export function dueDates(
  frequency: Frequency,
  anchor: string,
  nextDue: string,
  today: string,
  max: number = MAX_PER_RUN,
): Due {
  if (!isDay(today)) throw new Error(`invalid day: ${today}`);
  const dates: string[] = [];
  let next = nextDue;
  while (compare(next, today) <= 0 && dates.length < max) {
    dates.push(next);
    next = nextDate(frequency, anchor, next);
  }
  return { dates, nextDue: next };
}
