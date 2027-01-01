import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './categories.ts';
import { createdNow, initialRecurringFields, validateRecurringForm } from './recurring-form.ts';
import type { Recurring } from './types.ts';

const rule: Recurring = {
  id: 3,
  category: 'Salary',
  amountCents: 185000,
  note: 'Work',
  frequency: 'yearly',
  startDate: '2025-03-12',
  nextDue: '2027-03-12',
  endDate: null,
  active: true,
  auto: true,
};

describe('initialRecurringFields', () => {
  it('starts empty and monthly from the given day when adding', () => {
    expect(initialRecurringFields(null, '2026-11-01', CATEGORIES)).toEqual({
      direction: 'expense',
      category: null,
      amount: '',
      date: '2026-11-01',
      note: '',
      tags: [],
      frequency: 'monthly',
      endDate: '',
      active: true,
      auto: true,
    });
  });

  it('starts from the stored values when editing, with the first date', () => {
    expect(initialRecurringFields(rule, '2026-11-01', CATEGORIES)).toEqual({
      direction: 'income',
      category: 'Salary',
      amount: '1850,00',
      date: '2025-03-12',
      note: 'Work',
      tags: [],
      frequency: 'yearly',
      endDate: '',
      active: true,
      auto: true,
    });
  });
});

describe('validateRecurringForm', () => {
  const fields = {
    ...initialRecurringFields(null, '2026-11-01', CATEGORIES),
    category: 'Mortgage',
    amount: '750,00',
    note: ' Casa ',
  };

  it('builds the recurring movement to store', () => {
    expect(validateRecurringForm(fields, CATEGORIES)).toEqual({
      ok: true,
      value: {
        category: 'Mortgage',
        amountCents: 75000,
        note: 'Casa',
        frequency: 'monthly',
        startDate: '2026-11-01',
        endDate: null,
        active: true,
        auto: true,
      },
    });
  });

  it('keeps pause, end date and ask-first as they are', () => {
    const result = validateRecurringForm(
      { ...fields, active: false, auto: false, endDate: '2027-01-31' },
      CATEGORIES,
    );
    expect(result).toMatchObject({
      ok: true,
      value: { active: false, auto: false, endDate: '2027-01-31', amountCents: 75000 },
    });
  });

  it('allows no amount only when it asks first', () => {
    expect(validateRecurringForm({ ...fields, amount: '' }, CATEGORIES).ok).toBe(false);
    expect(validateRecurringForm({ ...fields, amount: '', auto: false }, CATEGORIES)).toMatchObject(
      {
        ok: true,
        value: { amountCents: null, auto: false },
      },
    );
    // A typed amount is still checked.
    expect(validateRecurringForm({ ...fields, amount: '0', auto: false }, CATEGORIES).ok).toBe(
      false,
    );
  });

  it('refuses an end date that is not a day or is before the first date', () => {
    for (const endDate of ['2026-02-30', '2026-10-31']) {
      const result = validateRecurringForm({ ...fields, endDate }, CATEGORIES);
      expect(result.ok, endDate).toBe(false);
    }
    expect(validateRecurringForm({ ...fields, endDate: '2026-11-01' }, CATEGORIES).ok).toBe(true);
  });

  it('says what is wrong, like the movement form', () => {
    const result = validateRecurringForm(
      { ...fields, category: null, amount: '0', date: '2026-02-30' },
      CATEGORIES,
    );
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(Object.keys(result.errors).sort()).toEqual(['amount', 'category', 'date']);
  });
});

describe('createdNow', () => {
  it('is zero for a first date in the future', () => {
    expect(createdNow('monthly', '2026-11-02', '2026-11-01')).toBe(0);
  });

  it('is one for a first date of today', () => {
    expect(createdNow('monthly', '2026-11-01', '2026-11-01')).toBe(1);
  });

  it('counts the past dates', () => {
    expect(createdNow('monthly', '2026-08-15', '2026-11-01')).toBe(3);
    expect(createdNow('yearly', '2023-03-12', '2026-11-01')).toBe(4);
  });
});

describe('end date, pause and the count on save', () => {
  const base = {
    ...initialRecurringFields(null, '2026-11-01', CATEGORIES),
    category: 'Mortgage',
    amount: '750,00',
    date: '2026-08-15',
  };

  it('stores the end date, or none when empty', () => {
    const none = validateRecurringForm(base, CATEGORIES);
    expect(none.ok && none.value.endDate).toBeNull();
    const some = validateRecurringForm({ ...base, endDate: '2027-01-15' }, CATEGORIES);
    expect(some.ok && some.value.endDate).toBe('2027-01-15');
  });

  it('refuses an end date that is not a day or is before the first date, on the end date field', () => {
    for (const endDate of ['2026-02-30', '2026-08-14']) {
      const result = validateRecurringForm({ ...base, endDate }, CATEGORIES);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.endDate).toBeTruthy();
    }
  });

  it('keeps the active switch', () => {
    const result = validateRecurringForm({ ...base, active: false }, CATEGORIES);
    expect(result.ok && result.value.active).toBe(false);
  });

  it('counts only up to the end date, and nothing while paused', () => {
    expect(createdNow('monthly', '2026-08-15', '2026-11-01', '2026-09-20')).toBe(2);
    expect(createdNow('monthly', '2026-08-15', '2026-11-01', '2027-01-01')).toBe(3);
    expect(createdNow('monthly', '2026-08-15', '2026-11-01', '', false)).toBe(0);
  });
});

describe('recurring form tags', () => {
  const base = initialRecurringFields(null, '2026-11-01', CATEGORIES);
  const filled = { ...base, category: 'Groceries', amount: '10,00' };

  it('carries the chosen tags into the recurring movement, and none when there are none', () => {
    const withTags = validateRecurringForm({ ...filled, tags: ['kids', 'holiday'] }, CATEGORIES);
    expect(withTags.ok && withTags.value.tags).toEqual(['holiday', 'kids']);
    const without = validateRecurringForm(filled, CATEGORIES);
    expect(without.ok && without.value).not.toHaveProperty('tags');
  });

  it('starts an edit with the tags of the stored one', () => {
    const rule: Recurring = {
      id: 1,
      category: 'Salary',
      amountCents: 100,
      note: null,
      frequency: 'monthly',
      startDate: '2026-01-01',
      nextDue: '2026-02-01',
      endDate: null,
      active: true,
      auto: true,
      tags: ['work'],
    };
    expect(initialRecurringFields(rule, '2026-11-01', CATEGORIES).tags).toEqual(['work']);
  });
});
