// What the graphs page shows for each of its two views, as plain functions.
import type { Category } from './categories.ts';
import { buildMonthView, type MonthView } from './view.ts';
import { addMonths, monthsOfYear, yearOf } from './date.ts';
import {
  firstMonth,
  monthSeries,
  monthsFrom,
  yearSeries,
  yearsWithData,
  type PeriodTotals,
} from './series.ts';
import type { Movement } from './types.ts';

/** `year`: the months of one year; `years`: one row per year with data. */
export type GraphMode = 'year' | 'years' | 'category';

/** Which twelve months the monthly view shows: a calendar year, or the twelve up to the current month. */
export type MonthsSpan = 'calendar' | 'last12';

/** The twelve months ending with `current`, oldest first. */
export function lastTwelveMonths(current: string): string[] {
  return Array.from({ length: 12 }, (_, i) => addMonths(current, i - 11));
}

/**
 * The years the "year" view can show, oldest first: those with movements, or
 * just `fallback` (the year on the home screen) when nothing is saved yet.
 */
export function yearChoices(movements: readonly Movement[], fallback: number): number[] {
  const years = yearsWithData(movements).map(Number);
  return years.length > 0 ? years : [fallback];
}

/** The year to show: `preferred` if it can be shown, otherwise the latest one that can. */
export function shownYear(choices: readonly number[], preferred: number): number {
  return choices.includes(preferred) ? preferred : choices[choices.length - 1];
}

/** The year `step` places (-1 or 1) away from `year` among the choices, or null at either end. */
export function neighbourYear(
  choices: readonly number[],
  year: number,
  step: -1 | 1,
): number | null {
  return choices[choices.indexOf(year) + step] ?? null;
}

/**
 * The bars and rows for a view from all the loaded movements. With nothing
 * saved yet the "years" view shows the year of `currentMonth` on its own.
 */
export function graphSeries(
  mode: GraphMode,
  movements: readonly Movement[],
  categories: readonly Category[],
  year: number,
  currentMonth: string,
  span: MonthsSpan = 'calendar',
  now: string = currentMonth,
): PeriodTotals[] {
  // Months before the first movement are not shown: there was nothing to record yet.
  const first = firstMonth(movements);
  if (mode === 'year' && span === 'last12') {
    return monthSeries(movements, categories, monthsFrom(lastTwelveMonths(now), first));
  }
  if (mode === 'year') {
    return monthSeries(movements, categories, monthsFrom(monthsOfYear(year), first));
  }
  return yearSeries(
    movements,
    categories,
    yearChoices(movements, yearOf(currentMonth)).map(String),
  );
}

/**
 * The month marked in the monthly view: the one the person tapped if it is among `months`,
 * otherwise `fallback` (the month on the home screen) if it is, otherwise none.
 */
export function selectedMonth(
  months: readonly string[],
  picked: string | null,
  fallback: string,
): string | null {
  if (picked !== null && months.includes(picked)) return picked;
  return months.includes(fallback) ? fallback : null;
}

/**
 * One year's money by category, with the same slices and rows as a month on the overview.
 * Monthly limits mean nothing over a year, so no row carries one. A movement whose
 * category is not in the list is counted under Expenses, as everywhere else.
 */
export function yearByCategory(
  movements: readonly Movement[],
  categories: readonly Category[],
  year: number,
): MonthView {
  const key = String(year).padStart(4, '0');
  // The month view sums one month, so the year's movements are all dated in its first month.
  const inYear = movements
    .filter((m) => m.date.startsWith(key))
    .map((m) => ({ ...m, date: `${key}-01-01` }));
  const withoutLimits = categories.map(({ monthlyLimitCents: _limit, ...rest }) => rest);
  const view = buildMonthView(inYear, `${key}-01`, withoutLimits);
  // A year lists only what was spent or earned in it; the month overview lists every active
  // category so that its comparison with the month before adds up.
  for (const direction of ['expense', 'income'] as const) {
    view[direction].totals = view[direction].totals.filter((row) => row.cents > 0);
  }
  return view;
}
