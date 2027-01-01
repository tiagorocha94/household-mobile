import { isDay, isMonth } from '../date.ts';
import {
  canSave,
  detailKindOf,
  detailState,
  parseDetail,
  recurringDetailOf,
  validateDetail,
} from '../movement-detail.ts';
import { isFrequency } from '../recurring.ts';
import { normalizeTags } from '../tags.ts';
import type { MovementDetail } from '../movement-detail.ts';
import type { NewMovement, NewRecurring } from './types.ts';

/**
 * Checks a movement before it is stored and returns it with the note trimmed
 * (an empty note becomes null). Mirrors the SQLite constraints so both storage
 * implementations refuse the same input.
 */
export function validateMovement(input: NewMovement): NewMovement {
  if (!isDay(input.date)) throw new Error(`invalid date: ${input.date}`);
  if (input.category.trim() === '') throw new Error('missing category');
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    throw new Error('amount must be a positive integer number of cents');
  }
  const note = input.note?.trim() ?? '';
  return {
    date: input.date,
    category: input.category,
    amountCents: input.amountCents,
    note: note === '' ? null : note,
    ...(input.detail === undefined
      ? {}
      : { detail: validateDetail(input.category, input.amountCents, input.detail) }),
    ...tagsPart(input.tags),
  };
}

/** The cleaned tags as a spread: nothing when there are none. Throws for an unusable tag. */
function tagsPart(tags: readonly string[] | undefined): { tags?: string[] } {
  if (tags === undefined) return {};
  const clean = normalizeTags(tags);
  return clean.length === 0 ? {} : { tags: clean };
}

/** Checks a recurring movement before it is stored; same rules as a movement, plus its schedule. */
export function validateRecurring(input: NewRecurring): NewRecurring {
  // Without an amount (allowed when it asks first) the rest is checked with a stand-in.
  const withoutAmount = input.amountCents === null && !input.auto;
  const base = validateMovement({
    date: input.startDate,
    category: input.category,
    amountCents: withoutAmount ? 1 : (input.amountCents ?? 0),
    note: input.note,
  });
  if (!isFrequency(input.frequency)) throw new Error(`invalid frequency: ${input.frequency}`);
  if (input.endDate !== null) {
    if (!isDay(input.endDate)) throw new Error(`invalid end date: ${input.endDate}`);
    if (input.endDate < base.date) throw new Error('end date is before the first date');
  }
  return {
    category: base.category,
    ...(input.detail === undefined
      ? {}
      : {
          detail: recurringDetail(
            base.category,
            withoutAmount ? null : base.amountCents,
            input.detail,
          ),
        }),
    ...tagsPart(input.tags),
    amountCents: withoutAmount ? null : base.amountCents,
    note: base.note,
    frequency: input.frequency,
    startDate: base.date,
    endDate: input.endDate,
    active: input.active === true,
    auto: input.auto === true,
  };
}

/**
 * Checks what a recurring movement says about where the money goes. With an amount it must fit it;
 * without one (it asks first) only the shape and the kind can be checked, and each movement made
 * from it keeps the detail only when it fits that movement's amount.
 */
function recurringDetail(category: string, amountCents: number | null, detail: MovementDetail) {
  const parsed = parseDetail(detail);
  if (parsed === null) throw new Error('invalid detail');
  if (parsed.kind !== detailKindOf(category)) {
    throw new Error(`category ${category} cannot carry a ${parsed.kind} detail`);
  }
  if (amountCents !== null && !canSave(detailState(category, amountCents, parsed))) {
    throw new Error('the detail does not fit the amount');
  }
  return recurringDetailOf(parsed);
}

/** Throws unless the text is a valid `YYYY-MM` month. */
export function requireMonth(month: string): void {
  if (!isMonth(month)) throw new Error(`invalid month: ${month}`);
}

/** Throws unless both are valid `YYYY-MM` months and `from` is not after `to`. */
export function requireMonthRange(from: string, to: string): void {
  requireMonth(from);
  requireMonth(to);
  if (from > to) throw new Error(`invalid range: ${from} is after ${to}`);
}
