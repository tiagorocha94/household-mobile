import { describe, expect, it } from 'vitest';
import { isEnded, monthlyTotals } from './recurring-list.ts';
import type { CategoryRef, Recurring } from './types.ts';

const categories: CategoryRef[] = [
  { name: 'Mortgage', direction: 'expense' },
  { name: 'Salary', direction: 'income' },
];
const r = (
  category: string,
  amountCents: number,
  frequency: Recurring['frequency'],
): Recurring => ({
  id: 1,
  category,
  amountCents,
  note: null,
  frequency,
  startDate: '2026-01-01',
  nextDue: '2026-12-01',
  endDate: null,
  active: true,
  auto: true,
});

describe('monthlyTotals', () => {
  it('is zero without recurring movements', () => {
    expect(monthlyTotals([], categories)).toEqual({ incomeCents: 0, expenseCents: 0 });
  });

  it('adds the monthly ones by direction and leaves the yearly ones out', () => {
    expect(
      monthlyTotals(
        [
          r('Mortgage', 75000, 'monthly'),
          r('Mortgage', 2999, 'monthly'),
          r('Salary', 185000, 'monthly'),
          r('Mortgage', 31240, 'yearly'),
        ],
        categories,
      ),
    ).toEqual({ incomeCents: 185000, expenseCents: 77999 });
  });

  it('counts a category that is not in the list as an expense', () => {
    expect(monthlyTotals([r('Old', 100, 'monthly')], categories).expenseCents).toBe(100);
  });

  it('leaves out paused ones and ones without an amount', () => {
    const paused = { ...r('Mortgage', 75000, 'monthly'), active: false };
    const asksFirst = { ...r('Mortgage', 0, 'monthly'), amountCents: null, auto: false };
    expect(monthlyTotals([paused, asksFirst], categories)).toEqual({
      incomeCents: 0,
      expenseCents: 0,
    });
  });
});

describe('isEnded', () => {
  it('is true only when the next date is after the end date', () => {
    expect(isEnded({ endDate: null, nextDue: '2030-01-01' })).toBe(false);
    expect(isEnded({ endDate: '2026-12-31', nextDue: '2026-12-31' })).toBe(false);
    expect(isEnded({ endDate: '2026-12-31', nextDue: '2027-01-01' })).toBe(true);
  });

  it('leaves ended ones out of the monthly totals', () => {
    const ended = {
      ...r('Mortgage', 75000, 'monthly'),
      endDate: '2026-11-30',
      nextDue: '2026-12-01',
    };
    expect(monthlyTotals([ended], categories)).toEqual({ incomeCents: 0, expenseCents: 0 });
  });
});
