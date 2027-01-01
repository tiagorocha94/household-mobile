// The add/edit form of a recurring movement as plain functions. It reuses the
// movement form's fields (the date is the first date) and adds the frequency.
import type { Category } from './categories.ts';
import { isDay } from './date.ts';
import { t } from './i18n/index.ts';
import { initialFields, validateForm, type FormErrors, type FormFields } from './form.ts';
import { dueDates, isFrequency, type Frequency } from './recurring.ts';
import type { NewRecurring } from './storage/types.ts';
import type { Direction, Recurring } from './types.ts';

export interface RecurringFields extends FormFields {
  frequency: Frequency;
  /** The last date, `YYYY-MM-DD`, or empty for no end. */
  endDate: string;
  /** Off pauses it. */
  active: boolean;
  /** Off makes it ask before creating each movement; the amount may then be empty. */
  auto: boolean;
}

/** Starting fields: empty (monthly, from `day`) when adding, the stored values when editing. */
export function initialRecurringFields(
  recurring: Recurring | null,
  day: string,
  categories: readonly Category[],
  direction: Direction = 'expense',
): RecurringFields {
  if (!recurring)
    return {
      ...initialFields(null, day, categories, direction),
      frequency: 'monthly',
      endDate: '',
      active: true,
      auto: true,
    };
  const base = initialFields(
    {
      id: recurring.id,
      date: recurring.startDate,
      category: recurring.category,
      amountCents: recurring.amountCents ?? 1,
      note: recurring.note,
      ...(recurring.tags ? { tags: recurring.tags } : {}),
    },
    day,
    categories,
    direction,
  );
  return {
    ...base,
    // No amount (it asks first): the field starts empty.
    amount: recurring.amountCents === null ? '' : base.amount,
    frequency: recurring.frequency,
    endDate: recurring.endDate ?? '',
    active: recurring.active,
    auto: recurring.auto,
  };
}

/** The movement form's errors plus one for the end date. */
export type RecurringErrors = FormErrors & { endDate?: string };

export type RecurringFormResult =
  { ok: true; value: NewRecurring } | { ok: false; errors: RecurringErrors };

/** Validates the fields like a movement's, and returns the recurring movement to store. */
export function validateRecurringForm(
  fields: RecurringFields,
  categories: readonly Category[],
): RecurringFormResult {
  // One that asks first may have no amount: it is typed when each one is confirmed.
  const noAmount = !fields.auto && fields.amount.trim() === '';
  const result = validateForm(noAmount ? { ...fields, amount: '1' } : fields, categories);
  if (!result.ok) return result;
  if (!isFrequency(fields.frequency)) return { ok: false, errors: {} };
  const end = fields.endDate.trim();
  if (end !== '' && !isDay(end)) {
    return { ok: false, errors: { endDate: t('form.realDate') } };
  }
  if (end !== '' && end < result.value.date) {
    return { ok: false, errors: { endDate: t('recurringForm.endBeforeStart') } };
  }
  return {
    ok: true,
    value: {
      category: result.value.category,
      amountCents: noAmount ? null : result.value.amountCents,
      note: result.value.note,
      ...(result.value.tags ? { tags: result.value.tags } : {}),
      frequency: fields.frequency,
      startDate: result.value.date,
      endDate: end === '' ? null : end,
      active: fields.active,
      auto: fields.auto,
    },
  };
}

/**
 * How many movements saving would create right now: the dates from the first
 * date up to today or the end date, whichever is earlier (at most one run's
 * worth). Zero for a first date in the future, and for a paused one.
 */
export function createdNow(
  frequency: Frequency,
  startDate: string,
  today: string,
  endDate = '',
  active = true,
): number {
  if (!active) return 0;
  const until = endDate !== '' && endDate < today ? endDate : today;
  return dueDates(frequency, startDate, startDate, until).dates.length;
}
