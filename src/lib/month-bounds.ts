// How far the month pickers go. They stay one month beyond the months that have movements, and the
// current month is always inside: an empty app shows the month before, this one and the next.
import { addMonths } from './date.ts';

/** The first and last month a picker offers. */
export interface MonthBounds {
  min: string;
  max: string;
}

/**
 * The months to offer, given the first and last month with a movement (null: none) and the current
 * month. Movements in the future count: after saving one, the month after it can be reached.
 */
export function monthBounds(
  range: { first: string; last: string } | null,
  current: string,
): MonthBounds {
  const first = range && range.first < current ? range.first : current;
  const last = range && range.last > current ? range.last : current;
  return { min: addMonths(first, -1), max: addMonths(last, 1) };
}
