// Money in and out per period (a month or a year), for the graphs page, and the geometry of its bar
// chart. Pure functions; the components only draw the result.
import { formatCents } from './money.ts';
import type { CategoryRef, Movement } from './types.ts';

/** One period's money in and out, and the result (income minus expenses). `period` is `YYYY-MM` or `YYYY`. */
export interface PeriodTotals {
  period: string;
  incomeCents: number;
  expenseCents: number;
  /** Positive is a profit, negative a loss. */
  netCents: number;
}

function seriesBy(
  movements: readonly Movement[],
  categories: readonly CategoryRef[],
  periods: readonly string[],
  periodOf: (date: string) => string,
): PeriodTotals[] {
  const direction = new Map(categories.map((c) => [c.name, c.direction]));
  const byPeriod = new Map<string, PeriodTotals>(
    periods.map((period) => [period, { period, incomeCents: 0, expenseCents: 0, netCents: 0 }]),
  );
  for (const m of movements) {
    const row = byPeriod.get(periodOf(m.date));
    if (!row) continue;
    if (direction.get(m.category) === 'income') row.incomeCents += m.amountCents;
    else row.expenseCents += m.amountCents;
  }
  for (const row of byPeriod.values()) row.netCents = row.incomeCents - row.expenseCents;
  return periods.map((period) => byPeriod.get(period)!);
}

/**
 * Totals per month for the given months, in the given order, including months
 * without movements (all zero). A movement whose category is not in the list is
 * counted as an expense, as on the home screen; movements of other months are
 * ignored.
 */
export function monthSeries(
  movements: readonly Movement[],
  categories: readonly CategoryRef[],
  months: readonly string[],
): PeriodTotals[] {
  return seriesBy(movements, categories, months, (date) => date.slice(0, 7));
}

/** Totals per calendar year for the given years (`YYYY`), same rules as `monthSeries`. */
export function yearSeries(
  movements: readonly Movement[],
  categories: readonly CategoryRef[],
  years: readonly string[],
): PeriodTotals[] {
  return seriesBy(movements, categories, years, (date) => date.slice(0, 4));
}

/** The years (`YYYY`) that have at least one movement, oldest first. */
export function yearsWithData(movements: readonly Movement[]): string[] {
  return [...new Set(movements.map((m) => m.date.slice(0, 4)))].sort();
}

/** The month (`YYYY-MM`) of the earliest movement, or null when there are none. */
export function firstMonth(movements: readonly Movement[]): string | null {
  let first: string | null = null;
  for (const m of movements) {
    const month = m.date.slice(0, 7);
    if (first === null || month < first) first = month;
  }
  return first;
}

/** The months from `first` on: earlier ones have no data to show or average. All of them without a first month. */
export function monthsFrom(months: readonly string[], first: string | null): string[] {
  return first === null ? [...months] : months.filter((m) => m >= first);
}

/** The sum of a series, for the total row. `period` is left empty. */
export function sumSeries(series: readonly PeriodTotals[]): PeriodTotals {
  const total: PeriodTotals = { period: '', incomeCents: 0, expenseCents: 0, netCents: 0 };
  for (const row of series) {
    total.incomeCents += row.incomeCents;
    total.expenseCents += row.expenseCents;
  }
  total.netCents = total.incomeCents - total.expenseCents;
  return total;
}

/** Whether a result is a profit, a loss or exactly even. */
export function resultKind(netCents: number): 'profit' | 'loss' | 'even' {
  return netCents > 0 ? 'profit' : netCents < 0 ? 'loss' : 'even';
}

/**
 * A result for display: "+1 700,00 €" for a profit, "-500,00 €" for a loss and
 * "0" when even. The sign carries the meaning as well as the colour.
 */
export function resultText(netCents: number): string {
  const kind = resultKind(netCents);
  if (kind === 'even') return '0';
  return `${kind === 'profit' ? '+' : '-'}${formatCents(Math.abs(netCents))}`;
}

/** Round steps (times a power of ten) a chart scale may end on, close together so the top hugs the data. */
const SCALE_STEPS = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/**
 * A round top for the chart's scale: the first step (1, 1.2, 1.5, 2, 2.5, 3, 4,
 * 5, 6 or 8 times a power of ten) at or above the largest value, in cents,
 * never below `floor` (100 € by default) so a quiet period does not look
 * dramatic. With nothing to show it is the floor.
 */
export function niceMax(maxCents: number, floor = 10_000): number {
  if (!(maxCents > floor)) return floor;
  const power = 10 ** Math.floor(Math.log10(maxCents));
  for (const step of SCALE_STEPS) {
    if (step * power >= maxCents) return step * power;
  }
  return 10 * power;
}

/**
 * One bar of the chart. A balance bar stands on the baseline when the month
 * made money and hangs from it when it lost; `cents` is signed for it.
 */
interface Bar {
  period: string;
  kind: 'income' | 'expense' | 'balance';
  x: number;
  y: number;
  width: number;
  height: number;
  cents: number;
}

/** A horizontal grid line with its value. */
interface Tick {
  cents: number;
  y: number;
}

/** Where everything goes in the chart's own coordinate space. */
export interface BarLayout {
  bars: Bar[];
  ticks: Tick[];
  /** The middle of each month's group of bars, in order, for the labels. */
  centers: number[];
  /** Left edge of the plot area (room for the axis labels is left of it). */
  plotLeft: number;
  plotRight: number;
  /** Where zero is. Bars stand on it; it is the plot's bottom unless a result is negative. */
  baselineY: number;
  /** The bottom edge of the plot area. */
  floorY: number;
  topCents: number;
  /** Zero, or below it when a result is negative. */
  bottomCents: number;
}

/**
 * Lays out three bars (income, expense, then balance) per month, side by side,
 * on a common scale from zero (or below it, when a month ended in a loss) to a
 * round top. The balance is not carried over from month to month, so it is a
 * bar like the other two. Zero-height bars are kept, so every month has its place.
 */
export function barLayout(
  series: readonly PeriodTotals[],
  width: number,
  height: number,
  margin: { left: number; right: number; top: number; bottom: number },
): BarLayout {
  const plotLeft = margin.left;
  const plotRight = width - margin.right;
  const plotTop = margin.top;
  const floorY = height - margin.bottom;
  const plotHeight = floorY - plotTop;
  const topCents = niceMax(
    Math.max(0, ...series.flatMap((s) => [s.incomeCents, s.expenseCents, s.netCents])),
  );
  const lowest = Math.min(0, ...series.map((s) => s.netCents));
  const bottomCents = lowest < 0 ? -niceMax(-lowest, 0) : 0;
  const scale = (cents: number) => (cents / (topCents - bottomCents)) * plotHeight;
  const baselineY = floorY - scale(-bottomCents);

  const slot = series.length === 0 ? 0 : (plotRight - plotLeft) / series.length;
  const barWidth = slot * 0.26;
  const gap = slot * 0.03;
  const bars: Bar[] = [];
  const centers: number[] = [];
  series.forEach((s, i) => {
    const center = plotLeft + slot * (i + 0.5);
    centers.push(center);
    const incomeHeight = scale(s.incomeCents);
    const expenseHeight = scale(s.expenseCents);
    bars.push({
      period: s.period,
      kind: 'income',
      x: center - barWidth * 1.5 - gap,
      y: baselineY - incomeHeight,
      width: barWidth,
      height: incomeHeight,
      cents: s.incomeCents,
    });
    bars.push({
      period: s.period,
      kind: 'expense',
      x: center - barWidth / 2,
      y: baselineY - expenseHeight,
      width: barWidth,
      height: expenseHeight,
      cents: s.expenseCents,
    });
    const balanceHeight = scale(Math.abs(s.netCents));
    bars.push({
      period: s.period,
      kind: 'balance',
      x: center + barWidth / 2 + gap,
      y: s.netCents >= 0 ? baselineY - balanceHeight : baselineY,
      width: barWidth,
      height: balanceHeight,
      cents: s.netCents,
    });
  });

  const tickCents = [...(bottomCents < 0 ? [bottomCents] : []), 0, topCents / 2, topCents];
  const ticks: Tick[] = tickCents.map((cents) => ({ cents, y: baselineY - scale(cents) }));
  return {
    bars,
    ticks,
    centers,
    plotLeft,
    plotRight,
    baselineY,
    floorY,
    topCents,
    bottomCents,
  };
}
