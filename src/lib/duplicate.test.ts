import { describe, expect, it } from 'vitest';
import { findDuplicate } from './duplicate.ts';
import type { Movement } from './types.ts';

const groceries: Movement = {
  id: 1,
  date: '2026-03-10',
  category: 'Groceries',
  amountCents: 1250,
  note: null,
};
const fields = { category: 'Groceries', amount: '12,50', date: '2026-03-10' };

describe('findDuplicate', () => {
  it('finds a movement with the same category, amount and day', () => {
    expect(findDuplicate(fields, [groceries])).toBe(groceries);
  });

  it('reads the amount the way the form does', () => {
    expect(findDuplicate({ ...fields, amount: '12.5' }, [groceries])).toBe(groceries);
  });

  it('ignores the note', () => {
    const noted = { ...groceries, note: 'Weekly shop' };
    expect(findDuplicate(fields, [noted])).toBe(noted);
  });

  it.each([
    ['another category', { category: 'Restaurant' }],
    ['another amount', { amount: '12,51' }],
    ['another day', { date: '2026-03-11' }],
  ])('does not warn for %s', (_name, change) => {
    expect(findDuplicate({ ...fields, ...change }, [groceries])).toBeNull();
  });

  it('says nothing while the fields are not valid yet', () => {
    expect(findDuplicate({ ...fields, category: null }, [groceries])).toBeNull();
    expect(findDuplicate({ ...fields, amount: '' }, [groceries])).toBeNull();
    expect(findDuplicate({ ...fields, amount: 'abc' }, [groceries])).toBeNull();
    expect(findDuplicate({ ...fields, date: '2026-02-30' }, [groceries])).toBeNull();
  });

  it('says nothing when the list is empty', () => {
    expect(findDuplicate(fields, [])).toBeNull();
  });
});
