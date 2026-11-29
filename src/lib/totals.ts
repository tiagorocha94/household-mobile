import { monthOf } from './date.ts';
import type { CategoryRef, Direction, Movement } from './types.ts';

/** A month's money in and money out, in cents. */
export interface DirectionTotals {
  income: number;
  expense: number;
}

/** One category's total for a month. */
export interface CategoryTotal {
  category: string;
  cents: number;
}

/** One slice of the pie. */
export interface Share {
  category: string;
  cents: number;
  /** Whole percent; the shares of one pie add up to exactly 100. */
  percent: number;
  /** Exact fraction of the total, 0 to 1, for drawing angles. */
  fraction: number;
}

function directionOf(categories: readonly CategoryRef[], name: string): Direction {
  const found = categories.find((c) => c.name === name);
  if (!found) throw new Error(`unknown category: ${name}`);
  return found.direction;
}

/** Totals of a month per direction. Throws on a movement with an unknown category. */
export function totalsByDirection(
  movements: readonly Movement[],
  categories: readonly CategoryRef[],
  month: string,
): DirectionTotals {
  const totals: DirectionTotals = { income: 0, expense: 0 };
  for (const m of movements) {
    if (monthOf(m.date) !== month) continue;
    totals[directionOf(categories, m.category)] += m.amountCents;
  }
  return totals;
}

/**
 * Totals of a month per category for one direction, largest first and then by
 * name. Categories without movements are left out.
 */
export function totalsByCategory(
  movements: readonly Movement[],
  categories: readonly CategoryRef[],
  month: string,
  direction: Direction,
): CategoryTotal[] {
  const sums = new Map<string, number>();
  for (const m of movements) {
    if (monthOf(m.date) !== month) continue;
    if (directionOf(categories, m.category) !== direction) continue;
    sums.set(m.category, (sums.get(m.category) ?? 0) + m.amountCents);
  }
  return [...sums]
    .map(([category, cents]) => ({ category, cents }))
    .sort((a, b) => b.cents - a.cents || (a.category < b.category ? -1 : 1));
}

/**
 * Turns category totals into pie shares. Percentages are whole numbers that add
 * up to exactly 100 (largest remainder); no total gives no shares.
 */
export function pieShares(totals: readonly CategoryTotal[]): Share[] {
  const sum = totals.reduce((acc, t) => acc + t.cents, 0);
  if (sum === 0) return [];
  const exact = totals.map((t) => (t.cents * 100) / sum);
  const percents = exact.map(Math.floor);
  let left = 100 - percents.reduce((a, b) => a + b, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of byRemainder) {
    if (left === 0) break;
    percents[index] += 1;
    left -= 1;
  }
  return totals.map((t, i) => ({
    category: t.category,
    cents: t.cents,
    percent: percents[i],
    fraction: t.cents / sum,
  }));
}
