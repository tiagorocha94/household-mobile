// What the notice "N recurring movements added" says, built from what was created.
import { compare, monthOf } from './date.ts';
import type { CategoryRef, Direction, Movement } from './types.ts';

export interface AddedSummary {
  count: number;
  /** The month of the latest movement added: where "View" goes. */
  month: string;
  /** The categories added, each once, in the order they first appear. */
  categories: string[];
  /** The movement, when exactly one was added. */
  single: { category: string; amountCents: number; direction: Direction } | null;
}

/** Summarises the movements a run created; null when there are none. */
export function summarizeAdded(
  added: readonly Movement[],
  categories: readonly CategoryRef[],
): AddedSummary | null {
  if (added.length === 0) return null;
  const latest = added.reduce((a, m) => (compare(m.date, a) > 0 ? m.date : a), added[0].date);
  const direction = (name: string): Direction =>
    categories.find((c) => c.name === name)?.direction ?? 'expense';
  const first = added[0];
  return {
    count: added.length,
    month: monthOf(latest),
    categories: [...new Set(added.map((m) => m.category))],
    single:
      added.length === 1
        ? {
            category: first.category,
            amountCents: first.amountCents,
            direction: direction(first.category),
          }
        : null,
  };
}
