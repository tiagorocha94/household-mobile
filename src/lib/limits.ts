import type { Category } from './categories.ts';
import type { IconName } from './icons.ts';

/** One category's spending against its monthly limit. */
export interface LimitRow {
  category: string;
  icon: IconName;
  color: string;
  usedCents: number;
  limitCents: number;
  exceeded: boolean;
  /** How far over the limit, in cents; 0 when not exceeded. */
  overCents: number;
  /** Used divided by the limit, capped at 1, for the width of the bar. */
  fill: number;
}

/**
 * The status of an amount against a limit. Reaching the limit exactly is not
 * exceeding it; one cent more is.
 */
export function limitStatus(
  usedCents: number,
  limitCents: number,
): Pick<LimitRow, 'exceeded' | 'overCents' | 'fill'> {
  if (!Number.isSafeInteger(limitCents) || limitCents <= 0)
    throw new Error('limit must be positive');
  const over = Math.max(0, usedCents - limitCents);
  return {
    exceeded: over > 0,
    overCents: over,
    fill: Math.min(1, Math.max(0, usedCents / limitCents)),
  };
}

/**
 * A row for every enabled category of the direction that has a monthly limit, in list
 * order, including those with nothing spent yet. `usedByCategory` maps a
 * category name to its total in cents for the month.
 */
export function limitRows(
  categories: readonly Category[],
  usedByCategory: ReadonlyMap<string, number>,
  direction: Category['direction'],
): LimitRow[] {
  const rows: LimitRow[] = [];
  for (const c of categories) {
    if (c.direction !== direction || c.enabled === false || c.monthlyLimitCents === undefined)
      continue;
    const usedCents = usedByCategory.get(c.name) ?? 0;
    rows.push({
      category: c.name,
      icon: c.icon,
      color: c.color,
      usedCents,
      limitCents: c.monthlyLimitCents,
      ...limitStatus(usedCents, c.monthlyLimitCents),
    });
  }
  return rows;
}
