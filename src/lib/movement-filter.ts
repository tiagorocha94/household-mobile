// What the movements page lists and how it sums it up, as plain functions over the month's rows.
import type { Category } from './categories.ts';
import type { Direction } from './types.ts';
import type { MovementRow } from './view.ts';

/** How many movements a list has, and what came in and went out in them. */
export interface RowTotals {
  count: number;
  incomeCents: number;
  expenseCents: number;
}

/** The count and the money in and out of the listed rows. */
export function rowTotals(
  rows: readonly Pick<MovementRow, 'direction' | 'amountCents'>[],
): RowTotals {
  const totals: RowTotals = { count: rows.length, incomeCents: 0, expenseCents: 0 };
  for (const row of rows) {
    if (row.direction === 'income') totals.incomeCents += row.amountCents;
    else totals.expenseCents += row.amountCents;
  }
  return totals;
}

/** How the movements are ordered. Within equal dates or amounts the one saved last comes first. */
export type MovementSort = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc';

/** The orders on offer, the default first. */
export const MOVEMENT_SORTS: readonly MovementSort[] = [
  'date-desc',
  'date-asc',
  'amount-desc',
  'amount-asc',
];

/**
 * The rows of the chosen categories; with none chosen, all of them (so "nothing selected" never
 * hides everything).
 */
export function filterRows<T extends Pick<MovementRow, 'category'>>(
  rows: readonly T[],
  selected: readonly string[],
): T[] {
  if (selected.length === 0) return [...rows];
  const chosen = new Set(selected);
  return rows.filter((r) => chosen.has(r.category));
}

/** With `on`, only the rows created by a recurring movement; otherwise all of them. */
export function onlyRecurring<T extends Pick<MovementRow, 'recurring'>>(
  rows: readonly T[],
  on: boolean,
): T[] {
  return on ? rows.filter((r) => r.recurring) : [...rows];
}

/** The rows in the chosen order; the input is left as it is. */
export function sortMovementRows<T extends Pick<MovementRow, 'id' | 'date' | 'amountCents'>>(
  rows: readonly T[],
  sort: MovementSort,
): T[] {
  const byNewest = (a: T, b: T) => b.date.localeCompare(a.date) || b.id - a.id;
  const compare: Record<MovementSort, (a: T, b: T) => number> = {
    'date-desc': byNewest,
    'date-asc': (a, b) => a.date.localeCompare(b.date) || b.id - a.id,
    'amount-desc': (a, b) => b.amountCents - a.amountCents || byNewest(a, b),
    'amount-asc': (a, b) => a.amountCents - b.amountCents || byNewest(a, b),
  };
  return [...rows].sort(compare[sort]);
}

/** What the Movements page lists: the chosen categories, recurring only if asked, in order. */
export function visibleRows<
  T extends Pick<MovementRow, 'id' | 'date' | 'amountCents' | 'category' | 'recurring'>,
>(
  rows: readonly T[],
  view: { selected: readonly string[]; recurringOnly: boolean; sort: MovementSort },
): T[] {
  return sortMovementRows(
    onlyRecurring(filterRows(rows, view.selected), view.recurringOnly),
    view.sort,
  );
}

/**
 * Whether the filter, sort and recurring buttons show. The simplified view hides them until one
 * is on, so whatever was switched on can always be switched off.
 */
export function toolsShown(view: {
  simplified: boolean;
  selected: readonly string[];
  recurringOnly: boolean;
  sort: MovementSort;
}): boolean {
  return (
    !view.simplified || view.selected.length > 0 || view.recurringOnly || view.sort !== 'date-desc'
  );
}

/** The selection with one category added, or removed when it was there. */
export function toggleCategory(selected: readonly string[], name: string): string[] {
  return selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name];
}

/** The selection with all of `names` added (`on`) or removed; other choices are kept. */
export function setCategories(
  selected: readonly string[],
  names: readonly string[],
  on: boolean,
): string[] {
  const group = new Set(names);
  const rest = selected.filter((n) => !group.has(n));
  return on ? [...rest, ...names] : rest;
}

/**
 * The categories the filter offers for one type, in the order given: the ones switched on, plus a
 * switched-off one that is already selected (so a choice can always be undone).
 */
export function filterChoices<T extends Pick<Category, 'name' | 'direction' | 'enabled'>>(
  categories: readonly T[],
  direction: Direction,
  selected: readonly string[],
): T[] {
  return categories.filter(
    (c) => c.direction === direction && (c.enabled !== false || selected.includes(c.name)),
  );
}

/** How many of `choices` are selected. */
export function selectedCount(
  choices: readonly Pick<Category, 'name'>[],
  selected: readonly string[],
): number {
  return choices.filter((c) => selected.includes(c.name)).length;
}
