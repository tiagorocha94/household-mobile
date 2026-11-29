import { describe, expect, it } from 'vitest';
import { summarizeAdded } from './recurring-notice.ts';
import type { CategoryRef, Movement } from './types.ts';

const categories: CategoryRef[] = [
  { name: 'Mortgage', direction: 'expense' },
  { name: 'Salary', direction: 'income' },
];
const m = (id: number, date: string, category: string, amountCents = 100): Movement => ({
  id,
  date,
  category,
  amountCents,
  note: null,
});

describe('summarizeAdded', () => {
  it('has nothing to say when nothing was added', () => {
    expect(summarizeAdded([], categories)).toBeNull();
  });

  it('describes one movement with its direction', () => {
    expect(summarizeAdded([m(1, '2026-11-01', 'Salary', 185000)], categories)).toEqual({
      count: 1,
      month: '2026-11',
      categories: ['Salary'],
      single: { category: 'Salary', amountCents: 185000, direction: 'income' },
    });
  });

  it('counts several, lists each category once and points at the latest month', () => {
    const s = summarizeAdded(
      [
        m(1, '2026-09-01', 'Mortgage'),
        m(2, '2026-10-01', 'Mortgage'),
        m(3, '2026-10-25', 'Salary'),
      ],
      categories,
    );
    expect(s).toEqual({
      count: 3,
      month: '2026-10',
      categories: ['Mortgage', 'Salary'],
      single: null,
    });
  });

  it('treats a category that is not in the list as an expense', () => {
    expect(summarizeAdded([m(1, '2026-11-01', 'Old')], categories)?.single?.direction).toBe(
      'expense',
    );
  });
});
