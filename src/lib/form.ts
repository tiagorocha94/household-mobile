// The add/edit form as plain functions: what the fields start as, and whether
// they make a valid movement. The component only shows the result.
import { CATEGORIES, type Category } from './categories.ts';
import { t } from './i18n/index.ts';
import { isDay } from './date.ts';
import { describeParseError, parseEuros } from './money.ts';
import { normalizeTags } from './tags.ts';
import type { NewMovement } from './storage/types.ts';
import type { Direction, Movement } from './types.ts';

/** The form's fields exactly as the person typed or picked them. */
export interface FormFields {
  direction: Direction;
  /** The picked category's name, or null while none is picked. */
  category: string | null;
  /** Euros as typed, for example `12,50`. */
  amount: string;
  /** `YYYY-MM-DD`. */
  date: string;
  note: string;
  /** The tags already chosen (cleaned and sorted); the one being typed is not in it yet. */
  tags: string[];
}

/** A message per invalid field. */
export interface FormErrors {
  category?: string;
  amount?: string;
  date?: string;
}

export type FormResult = { ok: true; value: NewMovement } | { ok: false; errors: FormErrors };

/** Formats cents as an editable amount: 1250 becomes `12,50`. */
export function centsToInput(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, '0');
  return `${whole},${fraction}`;
}

/**
 * The starting fields. Editing a movement starts from it; adding starts empty
 * with the given day (and the given category, when it fits the type). A movement whose category is no longer in the list
 * starts with no category picked, so the person must choose one.
 */
export function initialFields(
  movement: Movement | null,
  day: string,
  categories: readonly Category[] = CATEGORIES,
  direction: Direction = 'expense',
  category: string | null = null,
): FormFields {
  if (!movement) {
    const known = categories.find((c) => c.name === category && c.direction === direction);
    return {
      direction,
      category: known ? known.name : null,
      amount: '',
      date: day,
      note: '',
      tags: [],
    };
  }
  const known = categories.find((c) => c.name === movement.category);
  return {
    direction: known?.direction ?? direction,
    category: known ? known.name : null,
    amount: centsToInput(movement.amountCents),
    date: movement.date,
    note: movement.note ?? '',
    tags: movement.tags ? [...movement.tags] : [],
  };
}

/**
 * The categories to offer for a type: the enabled ones, plus the movement's own
 * category when it has been switched off, so editing an old movement still shows it.
 */
export function selectableCategories(
  categories: readonly Category[],
  direction: Direction,
  current: string | null,
): Category[] {
  return categories.filter(
    (c) => c.direction === direction && (c.enabled !== false || c.name === current),
  );
}

/** Switches the type tab; a picked category of the other type is cleared. */
export function withDirection(
  fields: FormFields,
  direction: Direction,
  categories: readonly Category[] = CATEGORIES,
): FormFields {
  if (fields.direction === direction) return fields;
  const keep = categories.some((c) => c.name === fields.category && c.direction === direction);
  return { ...fields, direction, category: keep ? fields.category : null };
}

/** Validates the fields and returns the movement to store, or the errors. */
export function validateForm(
  fields: FormFields,
  categories: readonly Category[] = CATEGORIES,
): FormResult {
  const errors: FormErrors = {};

  const category = categories.find(
    (c) => c.name === fields.category && c.direction === fields.direction,
  );
  if (!category) errors.category = t('form.pickCategory');

  const amount = parseEuros(fields.amount);
  if (!amount.ok) errors.amount = describeParseError(amount.error);

  if (!isDay(fields.date)) errors.date = t('form.realDate');

  if (errors.category || errors.amount || errors.date || !category || !amount.ok) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: {
      date: fields.date,
      category: category.name,
      amountCents: amount.cents,
      note: fields.note.trim() === '' ? null : fields.note.trim(),
      ...(fields.tags.length === 0 ? {} : { tags: normalizeTags(fields.tags) }),
    },
  };
}
