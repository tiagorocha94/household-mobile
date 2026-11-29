// One category over time, for the graphs page: its amount per month, how each month compares with
// the one before, and the geometry of its bar chart. Pure functions; the components only draw it.
import type { Category } from './categories.ts';
import { niceMax } from './series.ts';
import type { Direction, Movement } from './types.ts';

/** What one category came to in one month. */
export interface CategoryMonth {
  /** `YYYY-MM`. */
  period: string;
  cents: number;
}

/** The category's amount in each of the given months, in order, zero for quiet months. */
export function categorySeries(
  movements: readonly Movement[],
  category: string,
  months: readonly string[],
): CategoryMonth[] {
  const totals = new Map<string, number>(months.map((m) => [m, 0]));
  for (const m of movements) {
    if (m.category !== category) continue;
    const month = m.date.slice(0, 7);
    const sum = totals.get(month);
    if (sum !== undefined) totals.set(month, sum + m.amountCents);
  }
  return months.map((period) => ({ period, cents: totals.get(period)! }));
}

/** How a month compares with the one before. */
export interface CategoryRow extends CategoryMonth {
  /** Whole percent change against the previous month; null when there is nothing to compare. */
  changePercent: number | null;
  /** True for the month that is not over yet: its amount is shown, but not compared or averaged. */
  open: boolean;
}

/**
 * The rows of the table. The first month, a month after a month with nothing, and the month
 * that is still going on (`now`) and the months to come have no percentage.
 */
export function categoryRows(series: readonly CategoryMonth[], now: string): CategoryRow[] {
  return series.map((row, i) => {
    const open = row.period === now;
    const before = i > 0 ? series[i - 1].cents : 0;
    const changePercent =
      row.period >= now || before <= 0 ? null : Math.round(((row.cents - before) / before) * 100);
    return { ...row, changePercent, open };
  });
}

export interface CategoryStats {
  /** Everything in the shown months, the current one included. */
  totalCents: number;
  /** Average over the months that are over, quiet ones counted; null when none is over yet. */
  averageCents: number | null;
}

/** Months after `now` have not happened and the current month is not over, so neither is averaged. */
export function categoryStats(series: readonly CategoryMonth[], now: string): CategoryStats {
  const totalCents = series.reduce((sum, row) => sum + row.cents, 0);
  const over = series.filter((row) => row.period < now);
  const averageCents =
    over.length === 0
      ? null
      : Math.round(over.reduce((sum, row) => sum + row.cents, 0) / over.length);
  return { totalCents, averageCents };
}

/** Whether a change is for the better. More is worse for an expense and better for an income. */
export function changeTone(percent: number, direction: Direction): 'better' | 'worse' | 'flat' {
  if (percent === 0) return 'flat';
  const more = percent > 0;
  return more === (direction === 'income') ? 'better' : 'worse';
}

/** The categories of one direction, split into those in use and those switched off. */
export function splitCategories(
  categories: readonly Category[],
  direction: Direction,
): { active: Category[]; switchedOff: Category[] } {
  const ofDirection = categories.filter((c) => c.direction === direction);
  return {
    active: ofDirection.filter((c) => c.enabled !== false),
    switchedOff: ofDirection.filter((c) => c.enabled === false),
  };
}

/** The category shown first: the first expense category in use, else any in use, else the first. */
export function defaultCategory(categories: readonly Category[]): string | null {
  const inUse = categories.filter((c) => c.enabled !== false);
  return (inUse.find((c) => c.direction === 'expense') ?? inUse[0] ?? categories[0])?.name ?? null;
}

/** One bar of the category chart. */
interface CategoryBar {
  period: string;
  x: number;
  y: number;
  width: number;
  height: number;
  cents: number;
}

export interface CategoryBarLayout {
  bars: CategoryBar[];
  ticks: { cents: number; y: number }[];
  centers: number[];
  plotLeft: number;
  plotRight: number;
  floorY: number;
  /** Where the average line is; null without an average. */
  averageY: number | null;
}

/** Lays out one bar per month on a scale from zero to a round top, with the average as a line. */
export function categoryBarLayout(
  series: readonly CategoryMonth[],
  averageCents: number | null,
  width: number,
  height: number,
  margin: { left: number; right: number; top: number; bottom: number },
): CategoryBarLayout {
  const plotLeft = margin.left;
  const plotRight = width - margin.right;
  const floorY = height - margin.bottom;
  const plotHeight = floorY - margin.top;
  const topCents = niceMax(Math.max(0, averageCents ?? 0, ...series.map((s) => s.cents)));
  const scale = (cents: number) => (cents / topCents) * plotHeight;
  const slot = series.length === 0 ? 0 : (plotRight - plotLeft) / series.length;
  const barWidth = slot * 0.6;
  const centers = series.map((_, i) => plotLeft + slot * (i + 0.5));
  const bars = series.map((s, i) => ({
    period: s.period,
    x: centers[i] - barWidth / 2,
    y: floorY - scale(s.cents),
    width: barWidth,
    height: scale(s.cents),
    cents: s.cents,
  }));
  const ticks = [0, topCents / 2, topCents].map((cents) => ({ cents, y: floorY - scale(cents) }));
  return {
    bars,
    ticks,
    centers,
    plotLeft,
    plotRight,
    floorY,
    averageY: averageCents === null ? null : floorY - scale(averageCents),
  };
}
