// A soft warning when a movement being added looks like one already in the list:
// the same category, amount and day. It never blocks saving.
import type { FormFields } from './form.ts';
import { isDay } from './date.ts';
import { parseEuros } from './money.ts';
import type { Movement } from './types.ts';

/**
 * The movement that has the same category, amount and day as the typed fields, or
 * null. Nothing is found while the category, the amount or the day is not valid yet.
 */
export function findDuplicate(
  fields: Pick<FormFields, 'category' | 'amount' | 'date'>,
  existing: readonly Movement[],
): Movement | null {
  if (fields.category === null || !isDay(fields.date)) return null;
  const amount = parseEuros(fields.amount);
  if (!amount.ok) return null;
  return (
    existing.find(
      (m) =>
        m.category === fields.category && m.amountCents === amount.cents && m.date === fields.date,
    ) ?? null
  );
}
