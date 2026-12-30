// What the month screen shows, built from stored movements as plain data.
import { detailState } from './movement-detail.ts';
import { CATEGORIES, UNKNOWN_CATEGORY, type Category } from './categories.ts';
import type { IconName } from './icons.ts';
import { limitRows, type LimitRow } from './limits.ts';
import { pieShares, totalsByCategory, totalsByDirection, type DirectionTotals } from './totals.ts';
import type { CategoryRef, Direction, Movement } from './types.ts';

/** One line of the movements list. */
export interface MovementRow {
  id: number;
  date: string;
  category: string;
  icon: IconName;
  color: string;
  amountCents: number;
  /** Whether it is money in or out, for the sign and colour. */
  direction: Direction;
  note: string | null;
  /** The stored category is not in the list; the row can still be edited. */
  unknownCategory: boolean;
  /** Created by a recurring movement. */
  recurring: boolean;
  /** The category says where the money went and this movement has not said it (all of it) yet. */
  detailMissing: boolean;
  /** The movement's tags, alphabetical; empty for none. */
  tags: string[];
}

/** One slice of a tab's chart, with how to draw and name it. */
export interface ChartSlice {
  category: string;
  icon: IconName;
  color: string;
  cents: number;
  /** Whole percent; the slices of one chart add up to exactly 100. */
  percent: number;
  /** Exact fraction of the total, 0 to 1. */
  fraction: number;
}

/**
 * One line of the totals under the chart: a category, what it came to this
 * month and its share, and (for an expense with a monthly limit) the status
 * against that limit.
 */
export interface TotalRow extends ChartSlice {
  limit?: Pick<LimitRow, 'limitCents' | 'exceeded' | 'overCents' | 'fill'>;
}

/** One tab's content: its total, chart, per-category totals and rows (newest date first). */
interface TabView {
  totalCents: number;
  /** One slice per category with movements, largest first. */
  slices: ChartSlice[];
  /**
   * One line per category with movements, largest first, then every other
   * active category of the tab (0 %), in list order, so that what the
   * comparison with the previous month counts is always on the list.
   */
  totals: TotalRow[];
  rows: MovementRow[];
}

/** Both tabs of a month. */
export interface MonthView {
  totals: DirectionTotals;
  expense: TabView;
  income: TabView;
}

/**
 * Builds both tabs from the month's movements (already newest first). A
 * movement whose category is not in the list, for example one saved before the
 * list changed, is shown under Expenses as "unknown" so it stays visible and
 * can be edited or deleted instead of breaking the screen.
 */
export function buildMonthView(
  movements: readonly Movement[],
  month: string,
  categories: readonly Category[] = CATEGORIES,
): MonthView {
  const known = new Map(categories.map((c) => [c.name, c]));
  const refs: CategoryRef[] = [...categories];
  for (const m of movements) {
    if (!known.has(m.category)) {
      refs.push({ name: m.category, direction: 'expense' });
      known.set(m.category, { ...UNKNOWN_CATEGORY, name: m.category, direction: 'expense' });
    }
  }

  const view: MonthView = {
    totals: totalsByDirection(movements, refs, month),
    expense: { totalCents: 0, slices: [], totals: [], rows: [] },
    income: { totalCents: 0, slices: [], totals: [], rows: [] },
  };
  for (const direction of ['expense', 'income'] as const) {
    const totals = totalsByCategory(movements, refs, month, direction);
    const shares = pieShares(totals);
    view[direction].totalCents = view.totals[direction];
    view[direction].slices = shares.map((share) => {
      const category = known.get(share.category)!;
      return {
        category: share.category,
        icon: category.icon,
        color: category.color,
        cents: share.cents,
        percent: share.percent,
        fraction: share.fraction,
      };
    });
    const limits = new Map(
      limitRows(categories, new Map(totals.map((t) => [t.category, t.cents])), direction).map(
        (l) => [l.category, l],
      ),
    );
    const withLimit = (slice: ChartSlice): TotalRow => {
      const l = limits.get(slice.category);
      return l
        ? {
            ...slice,
            limit: {
              limitCents: l.limitCents,
              exceeded: l.exceeded,
              overCents: l.overCents,
              fill: l.fill,
            },
          }
        : slice;
    };
    const spent = new Set(view[direction].slices.map((sl) => sl.category));
    const unspent: TotalRow[] = categories
      .filter((c) => c.direction === direction && c.enabled !== false && !spent.has(c.name))
      .map((c) =>
        withLimit({
          category: c.name,
          icon: c.icon,
          color: c.color,
          cents: 0,
          percent: 0,
          fraction: 0,
        }),
      );
    view[direction].totals = [...view[direction].slices.map(withLimit), ...unspent];
  }

  for (const m of movements) {
    if (!m.date.startsWith(month)) continue;
    const category = known.get(m.category)!;
    view[category.direction as Direction].rows.push({
      id: m.id,
      date: m.date,
      category: m.category,
      icon: category.icon,
      color: category.color,
      amountCents: m.amountCents,
      direction: category.direction as Direction,
      note: m.note,
      unknownCategory: !categories.some((c) => c.name === m.category),
      recurring: m.recurringId !== undefined,
      detailMissing: detailState(m.category, m.amountCents, m.detail ?? null) === 'missing',
      tags: m.tags ?? [],
    });
  }
  return view;
}

/** Every movement of the month whatever its type, newest date first (the latest saved first within a day). */
export function allRows(view: Pick<MonthView, 'expense' | 'income'>): MovementRow[] {
  return [...view.expense.rows, ...view.income.rows].sort(
    (a, b) => b.date.localeCompare(a.date) || b.id - a.id,
  );
}
