import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './categories.ts';
import { compareMonths, comparisonBasis, deltaOf } from './compare.ts';
import type { Movement } from './types.ts';

let id = 1;
const mv = (date: string, category: string, amountCents: number): Movement => ({
  id: id++,
  date,
  category,
  amountCents,
  note: null,
});

describe('deltaOf', () => {
  it('tells apart nothing, new, same, more and less', () => {
    expect(deltaOf(0, 0).kind).toBe('none');
    expect(deltaOf(500, 0)).toMatchObject({ kind: 'new', percent: null });
    expect(deltaOf(500, 500)).toMatchObject({ kind: 'same', percent: 0 });
    expect(deltaOf(1200, 1000)).toMatchObject({ kind: 'more', percent: 20 });
    expect(deltaOf(650, 1000)).toMatchObject({ kind: 'less', percent: -35 });
  });

  it('has a percent when the amount went to nothing', () => {
    expect(deltaOf(0, 1000)).toMatchObject({ kind: 'less', percent: -100 });
  });
});

describe('comparisonBasis', () => {
  it('compares a running month with the same days, and a finished one as a whole', () => {
    expect(comparisonBasis('2026-11', '2026-11-07')).toEqual({
      kind: 'sameDays',
      toDay: 7,
      previousToDay: 7,
    });
    expect(comparisonBasis('2026-10', '2026-11-07')).toEqual({ kind: 'whole' });
  });

  it('has nothing for a month that has not started', () => {
    expect(comparisonBasis('2026-12', '2026-11-07')).toBeNull();
  });

  it('stops at the last day of a shorter previous month', () => {
    expect(comparisonBasis('2026-03', '2026-03-31')).toEqual({
      kind: 'sameDays',
      toDay: 31,
      previousToDay: 28,
    });
  });
});

describe('compareMonths', () => {
  const october = [
    mv('2026-10-02', 'Groceries', 10000),
    mv('2026-10-05', 'Restaurant', 4000),
    mv('2026-10-20', 'Groceries', 5000),
    mv('2026-10-01', 'Salary', 200000),
  ];
  const november = [
    mv('2026-11-03', 'Groceries', 12000),
    mv('2026-11-06', 'Electricity', 7900),
    mv('2026-11-01', 'Salary', 200000),
  ];

  it('compares the days so far of a running month with the same days before', () => {
    const c = compareMonths(november, october, '2026-11', CATEGORIES, '2026-11-07')!;
    expect(c.previous).toBe('2026-10');
    // 1–7 October: 10 000 + 4 000; 1–7 November: 12 000 + 7 900.
    expect(c.expense).toMatchObject({
      cents: 19900,
      previousCents: 14000,
      kind: 'more',
      percent: 42,
    });
    expect(c.income.kind).toBe('same');
    expect(c.categories.get('Groceries')).toMatchObject({ cents: 12000, previousCents: 10000 });
    expect(c.categories.get('Electricity')!.kind).toBe('new');
    expect(c.categories.get('Restaurant')!.kind).toBe('less');
  });

  it('ignores movements dated after today in the running month', () => {
    const later = [...november, mv('2026-11-25', 'Groceries', 99999)];
    const c = compareMonths(later, october, '2026-11', CATEGORIES, '2026-11-07')!;
    expect(c.categories.get('Groceries')!.cents).toBe(12000);
  });

  it('compares a finished month with the whole one before', () => {
    const september = [mv('2026-09-30', 'Groceries', 20000)];
    const c = compareMonths(october, september, '2026-10', CATEGORIES, '2026-11-07')!;
    expect(c.basis).toEqual({ kind: 'whole' });
    expect(c.categories.get('Groceries')).toMatchObject({ cents: 15000, previousCents: 20000 });
    expect(c.income.kind).toBe('new');
  });

  it('counts a category that is not in the list as an expense', () => {
    const c = compareMonths(
      [mv('2026-11-02', 'Old thing', 300)],
      [],
      '2026-11',
      CATEGORIES,
      '2026-11-07',
    )!;
    expect(c.expense).toMatchObject({ cents: 300, kind: 'new' });
    expect(c.income.kind).toBe('none');
  });

  it('is null for a month that has not started', () => {
    expect(compareMonths([], october, '2026-12', CATEGORIES, '2026-11-07')).toBeNull();
  });
});
