import type { Movement } from '../types.ts';

export interface AutomaticMovementGroup {
  date: string;
  count: number;
}

/** Counts newly created automatic movements once per movement date. */
export function groupAutomaticMovementsByDate(
  movements: readonly Pick<Movement, 'date'>[],
): AutomaticMovementGroup[] {
  const counts = new Map<string, number>();
  for (const movement of movements) {
    counts.set(movement.date, (counts.get(movement.date) ?? 0) + 1);
  }
  return [...counts]
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
