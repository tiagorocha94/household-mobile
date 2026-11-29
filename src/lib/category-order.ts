// Each phone's own order of the categories, so the ones used most come first. Only the order is
// stored here (as a list of names in the settings table, like the other per-phone choices, and
// never sent); names, icons and colours stay fixed in categories.ts. A category missing from the
// list, for example one added by a later version, follows the listed ones in its fixed place.
import type { Category } from './categories.ts';
import type { Storage } from './storage/types.ts';

/** The settings key holding the order. */
const ORDER_KEY = 'category_order';

/** Category names, first to last. */
export type CategoryOrder = readonly string[];

/** Reads stored JSON; anything unreadable is ignored so the fixed order applies. */
export function parseOrder(json: string | null): string[] {
  if (json === null) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((n): n is string => typeof n === 'string'))];
}

/** The categories in this phone's order; unlisted ones keep their fixed order after the listed ones. */
export function sortByOrder<T extends Pick<Category, 'name'>>(
  categories: readonly T[],
  order: CategoryOrder,
): T[] {
  const rank = new Map(order.map((name, i) => [name, i]));
  const fixed = new Map(categories.map((c, i) => [c.name, i]));
  return [...categories].sort((a, b) => {
    const ra = rank.get(a.name) ?? Infinity;
    const rb = rank.get(b.name) ?? Infinity;
    if (ra !== rb) return ra < rb ? -1 : 1;
    return fixed.get(a.name)! - fixed.get(b.name)!;
  });
}

/** `names` with the one at `from` moved to `to` (both indexes into the list). */
export function moveItem<T>(names: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= names.length || to >= names.length) {
    return [...names];
  }
  const next = [...names];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * The full order after one group of categories (those of one type, switched on) was rearranged:
 * `group` is its new order, and it takes over the places the group's categories held in `all`, so
 * everything else stays where it was.
 */
export function withGroupOrder(all: readonly string[], group: readonly string[]): string[] {
  const members = new Set(group);
  const queue = [...group];
  return all.map((name) => (members.has(name) ? queue.shift()! : name));
}

/**
 * Where a dragged row lands: how many of the other rows have their middle above the pointer.
 * `middles` are the other rows' vertical middles, top to bottom.
 */
export function dropIndex(pointerY: number, middles: readonly number[]): number {
  return middles.filter((m) => m < pointerY).length;
}

/** Loads this phone's order. */
export async function loadOrder(storage: Storage): Promise<string[]> {
  return parseOrder(await storage.getSetting(ORDER_KEY));
}

/** Stores this phone's order. */
export async function saveOrder(storage: Storage, order: CategoryOrder): Promise<void> {
  await storage.setSetting(ORDER_KEY, JSON.stringify(order));
}
