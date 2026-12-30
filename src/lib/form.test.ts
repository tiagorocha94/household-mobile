import { describe, expect, it } from 'vitest';
import {
  centsToInput,
  initialFields,
  validateForm,
  withDirection,
  type FormFields,
} from './form.ts';
import type { Movement } from './types.ts';

const valid = (over: Partial<FormFields> = {}): FormFields => ({
  direction: 'expense',
  category: 'Restaurant',
  amount: '12,50',
  date: '2026-03-10',
  note: '',
  tags: [],
  ...over,
});

describe('validateForm', () => {
  it('turns valid fields into a movement', () => {
    expect(validateForm(valid({ note: '  Lunch  ' }))).toEqual({
      ok: true,
      value: { date: '2026-03-10', category: 'Restaurant', amountCents: 1250, note: 'Lunch' },
    });
  });

  it('stores an empty note as null', () => {
    const result = validateForm(valid({ note: '   ' }));
    expect(result.ok && result.value.note).toBeNull();
  });

  it('accepts a point or a comma and both directions', () => {
    const a = validateForm(valid({ amount: '3.5' }));
    expect(a.ok && a.value.amountCents).toBe(350);
    const b = validateForm(valid({ direction: 'income', category: 'Salary', amount: '2400' }));
    expect(b.ok && b.value).toMatchObject({ category: 'Salary', amountCents: 240000 });
  });

  it('requires a category', () => {
    const r = validateForm(valid({ category: null }));
    expect(r).toEqual({ ok: false, errors: { category: 'Pick a category.' } });
  });

  it('refuses a category of the other type', () => {
    const r = validateForm(valid({ direction: 'income', category: 'Restaurant' }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.category).toBeDefined();
  });

  it('refuses a category that is not in the list', () => {
    expect(validateForm(valid({ category: 'test' })).ok).toBe(false);
  });

  it.each(['', '0', '0,001', '-1', '1e3', 'abc', '1.234,50'])('refuses the amount %j', (amount) => {
    const r = validateForm(valid({ amount }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.amount).toBeTruthy();
    expect(!r.ok && r.errors.category).toBeUndefined();
    expect(!r.ok && r.errors.date).toBeUndefined();
  });

  it.each(['', '2026-02-30', '2026-3-1', '10/03/2026'])('refuses the date %j', (date) => {
    const r = validateForm(valid({ date }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.date).toBeTruthy();
  });

  it('reports every invalid field at once', () => {
    const r = validateForm({
      direction: 'expense',
      category: null,
      amount: '',
      date: '',
      note: '',
      tags: [],
    });
    expect(r.ok).toBe(false);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['amount', 'category', 'date']);
  });
});

describe('initialFields', () => {
  const movement: Movement = {
    id: 3,
    date: '2026-03-05',
    category: 'Salary',
    amountCents: 240005,
    note: null,
  };

  it('starts an empty form on the given day', () => {
    expect(initialFields(null, '2026-03-20')).toEqual({
      direction: 'expense',
      category: null,
      amount: '',
      date: '2026-03-20',
      note: '',
      tags: [],
    });
    expect(initialFields(null, '2026-03-20', undefined, 'income').direction).toBe('income');
  });

  it('starts with the given category picked when it fits the type', () => {
    expect(initialFields(null, '2026-03-20', undefined, 'expense', 'Groceries').category).toBe(
      'Groceries',
    );
    expect(initialFields(null, '2026-03-20', undefined, 'income', 'Groceries').category).toBeNull();
    expect(initialFields(null, '2026-03-20', undefined, 'expense', 'nope').category).toBeNull();
  });

  it('starts from the movement being edited, on its own tab', () => {
    expect(initialFields(movement, '2026-03-20')).toEqual({
      direction: 'income',
      category: 'Salary',
      amount: '2400,05',
      date: '2026-03-05',
      note: '',
      tags: [],
    });
  });

  it('leaves the category empty when the stored one is not in the list', () => {
    const f = initialFields({ ...movement, category: 'test', note: 'x' }, '2026-03-20');
    expect(f).toMatchObject({ category: null, direction: 'expense', note: 'x' });
  });

  it('round-trips an edited amount without changing it', () => {
    const f = initialFields(movement, '2026-03-20');
    const r = validateForm(f);
    expect(r.ok && r.value.amountCents).toBe(240005);
  });
});

describe('withDirection', () => {
  it('clears a category of the other type', () => {
    expect(withDirection(valid(), 'income').category).toBeNull();
  });

  it('keeps the category when it belongs to the new type', () => {
    const income = valid({ direction: 'income', category: 'Salary' });
    expect(withDirection(income, 'income')).toBe(income);
    expect(withDirection(valid(), 'expense').category).toBe('Restaurant');
  });
});

describe('centsToInput', () => {
  it.each([
    [1250, '12,50'],
    [5, '0,05'],
    [100, '1,00'],
    [123456, '1234,56'],
  ])('shows %i as %s', (cents, text) => {
    expect(centsToInput(cents)).toBe(text);
  });

  it('carries the chosen tags into the movement, and none when there are none', () => {
    const withTags = validateForm(valid({ tags: ['kids', 'holiday'] }));
    expect(withTags.ok && withTags.value.tags).toEqual(['holiday', 'kids']);
    const without = validateForm(valid());
    expect(without.ok && without.value).not.toHaveProperty('tags');
  });

  it('starts an edit with the movement tags and an add with none', () => {
    expect(initialFields(null, '2026-03-10').tags).toEqual([]);
    const movement = {
      id: 1,
      date: '2026-03-10',
      category: 'Restaurant',
      amountCents: 1250,
      note: null,
      tags: ['kids'],
    } as Movement;
    expect(initialFields(movement, '2026-03-11').tags).toEqual(['kids']);
  });
});
