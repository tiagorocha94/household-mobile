// How a month compares with the one before, for the overview. A month that is still running is
// compared with the same days of the previous month; a finished month with the whole of it.
// Pure functions; the screen only words and draws the result.
import { daysInMonth, monthOf, previousMonth, today as todayOf } from './date.ts';
import type { CategoryRef, Direction, Movement } from './types.ts';

/** Which days of the two months are compared. */
export type Basis =
  /** Days 1 to `toDay` of this month against days 1 to `previousToDay` of the one before. */
  { kind: 'sameDays'; toDay: number; previousToDay: number } | { kind: 'whole' };

/** What was compared, and how the amount changed. */
export interface Delta {
  /** This month's amount in the compared days. */
  cents: number;
  /** The previous month's amount in the compared days. */
  previousCents: number;
  /** `none`: nothing in either; `new`: nothing before; otherwise how it changed. */
  kind: 'none' | 'new' | 'same' | 'more' | 'less';
  /** Whole percent change; null when the previous amount was zero. */
  percent: number | null;
}

export interface MonthComparison {
  basis: Basis;
  /** The month the amounts are compared with. */
  previous: string;
  expense: Delta;
  income: Delta;
  /** By category name. */
  categories: Map<string, Delta>;
}

export function deltaOf(cents: number, previousCents: number): Delta {
  const kind =
    cents === 0 && previousCents === 0
      ? 'none'
      : previousCents === 0
        ? 'new'
        : cents === previousCents
          ? 'same'
          : cents > previousCents
            ? 'more'
            : 'less';
  const percent =
    previousCents > 0 ? Math.round(((cents - previousCents) / previousCents) * 100) : null;
  return { cents, previousCents, kind, percent };
}

/**
 * The days to compare for `month` as seen on `todayDay`, or null for a month that has not started.
 * Where the previous month is shorter (the 31st against a 30-day month) its last day is the limit.
 */
export function comparisonBasis(month: string, todayDay: string): Basis | null {
  const thisMonth = monthOf(todayDay);
  if (month > thisMonth) return null;
  if (month < thisMonth) return { kind: 'whole' };
  const toDay = Number(todayDay.slice(8, 10));
  return {
    kind: 'sameDays',
    toDay,
    previousToDay: Math.min(toDay, daysInMonth(previousMonth(month))),
  };
}

const dayOf = (m: Movement) => Number(m.date.slice(8, 10));

/**
 * Compares `month` with the month before it. `current` and `previous` are the movements of those
 * two months; a category that is not in `categories` counts as an expense, as on the overview.
 * Null for a month that has not started.
 */
export function compareMonths(
  current: readonly Movement[],
  previous: readonly Movement[],
  month: string,
  categories: readonly CategoryRef[],
  todayDay: string = todayOf(),
): MonthComparison | null {
  const basis = comparisonBasis(month, todayDay);
  if (basis === null) return null;
  const direction = new Map<string, Direction>(categories.map((c) => [c.name, c.direction]));
  const upTo = (movements: readonly Movement[], toDay: number) =>
    basis.kind === 'whole' ? movements : movements.filter((m) => dayOf(m) <= toDay);
  const nowIn = upTo(current, basis.kind === 'sameDays' ? basis.toDay : 0);
  const before = upTo(previous, basis.kind === 'sameDays' ? basis.previousToDay : 0);

  const sums = (movements: readonly Movement[]) => {
    const byCategory = new Map<string, number>();
    const byDirection = { expense: 0, income: 0 };
    for (const m of movements) {
      byCategory.set(m.category, (byCategory.get(m.category) ?? 0) + m.amountCents);
      byDirection[direction.get(m.category) ?? 'expense'] += m.amountCents;
    }
    return { byCategory, byDirection };
  };
  const now = sums(nowIn);
  const then = sums(before);

  const names = new Set([...now.byCategory.keys(), ...then.byCategory.keys()]);
  return {
    basis,
    previous: previousMonth(month),
    expense: deltaOf(now.byDirection.expense, then.byDirection.expense),
    income: deltaOf(now.byDirection.income, then.byDirection.income),
    categories: new Map(
      [...names].map((name) => [
        name,
        deltaOf(now.byCategory.get(name) ?? 0, then.byCategory.get(name) ?? 0),
      ]),
    ),
  };
}
