import { describe, expect, it } from 'vitest';
import { CATEGORIES, type Category } from './categories.ts';
import { allRows, buildMonthView } from './view.ts';
import type { Movement } from './types.ts';

let id = 1;
const mv = (
  date: string,
  category: string,
  amountCents: number,
  note: string | null = null,
): Movement => ({
  id: id++,
  date,
  category,
  amountCents,
  note,
});

// Newest date first, as the storage returns them.
const march: Movement[] = [
  mv('2026-03-22', 'Restaurant', 3500, 'Dinner'),
  mv('2026-03-05', 'Groceries', 4000),
  mv('2026-03-05', 'Groceries', 2500),
  mv('2026-03-01', 'Salary', 240000),
];

describe('buildMonthView', () => {
  it('splits movements into the two tabs with their totals', () => {
    const v = buildMonthView(march, '2026-03');
    expect(v.expense.totalCents).toBe(10000);
    expect(v.income.totalCents).toBe(240000);
    expect(v.totals).toEqual({ income: 240000, expense: 10000 });
    expect(v.expense.rows.map((r) => r.category)).toEqual(['Restaurant', 'Groceries', 'Groceries']);
    expect(v.income.rows.map((r) => r.category)).toEqual(['Salary']);
  });

  it('keeps the incoming order (newest first)', () => {
    const v = buildMonthView(march, '2026-03');
    expect(v.expense.rows.map((r) => r.date)).toEqual(['2026-03-22', '2026-03-05', '2026-03-05']);
  });

  it('gives each row its category icon and colour', () => {
    const [restaurant] = buildMonthView(march, '2026-03').expense.rows;
    expect(restaurant).toMatchObject({
      icon: 'utensils',
      color: '#E76F51',
      amountCents: 3500,
      note: 'Dinner',
      unknownCategory: false,
      recurring: false,
    });
  });

  it('marks the rows that a recurring movement created', () => {
    const v = buildMonthView(
      [mv('2026-03-02', 'Water', 900), { ...mv('2026-03-01', 'Mortgage', 75000), recurringId: 4 }],
      '2026-03',
    );
    expect(v.expense.rows.map((r) => [r.category, r.recurring])).toEqual([
      ['Water', false],
      ['Mortgage', true],
    ]);
  });

  it('is empty for a month without movements', () => {
    const v = buildMonthView([], '2026-05');
    expect(v.expense).toMatchObject({ totalCents: 0, slices: [], rows: [] });
    expect(v.income).toMatchObject({ totalCents: 0, slices: [], rows: [] });
    expect(v.expense.totals.every((r) => r.cents === 0)).toBe(true);
  });

  it('ignores movements of other months', () => {
    const v = buildMonthView([...march, mv('2026-04-01', 'Mortgage', 80000)], '2026-03');
    expect(v.expense.totalCents).toBe(10000);
    expect(v.expense.rows).toHaveLength(3);
  });

  it('shows a movement with an unknown category under expenses instead of failing', () => {
    const v = buildMonthView(
      [mv('2026-03-10', 'test', 1250, 'Test movement'), ...march],
      '2026-03',
    );
    const unknown = v.expense.rows.find((r) => r.category === 'test');
    expect(unknown).toMatchObject({
      unknownCategory: true,
      icon: 'circle-question-mark',
      amountCents: 1250,
    });
    expect(v.expense.totalCents).toBe(11250);
    expect(v.income.totalCents).toBe(240000);
  });
});

// The fixed list has no limits (they are per phone), so these tests give some to a few categories.
const withLimits: readonly Category[] = CATEGORIES.map((c) =>
  c.name === 'Groceries'
    ? { ...c, monthlyLimitCents: 30000 }
    : c.name === 'Restaurant'
      ? { ...c, monthlyLimitCents: 15000 }
      : c.name === 'Transportation'
        ? { ...c, monthlyLimitCents: 8000 }
        : c,
);

describe('buildMonthView chart and limits', () => {
  it('has one slice per category with movements, largest first', () => {
    const v = buildMonthView(march, '2026-03');
    expect(v.expense.slices.map((s) => [s.category, s.cents])).toEqual([
      ['Groceries', 6500],
      ['Restaurant', 3500],
    ]);
    expect(v.income.slices.map((s) => s.category)).toEqual(['Salary']);
  });

  it('leaves out categories with no movements', () => {
    const v = buildMonthView(march, '2026-03');
    expect(v.expense.slices.map((s) => s.category)).not.toContain('Mortgage');
  });

  it('has shares that add up to 100 percent and to the tab total', () => {
    const many = [
      mv('2026-03-01', 'Restaurant', 100),
      mv('2026-03-01', 'Groceries', 100),
      mv('2026-03-01', 'Mortgage', 100),
      mv('2026-03-02', 'Health', 7),
      mv('2026-03-03', 'Transportation', 333),
    ];
    const v = buildMonthView(many, '2026-03');
    const slices = v.expense.slices;
    expect(slices.reduce((sum, s) => sum + s.percent, 0)).toBe(100);
    expect(slices.reduce((sum, s) => sum + s.cents, 0)).toBe(v.expense.totalCents);
    expect(slices.reduce((sum, s) => sum + s.fraction, 0)).toBeCloseTo(1, 10);
  });

  it('gives slices the colour and icon of their category', () => {
    const [first] = buildMonthView(march, '2026-03').expense.slices;
    expect(first).toMatchObject({
      category: 'Groceries',
      color: '#65A30D',
      icon: 'shopping-basket',
    });
  });

  it('shows an unknown category as a grey slice instead of failing', () => {
    const v = buildMonthView([mv('2026-03-10', 'test', 500)], '2026-03');
    expect(v.expense.slices).toMatchObject([
      { category: 'test', icon: 'circle-question-mark', percent: 100 },
    ]);
  });

  it('has a totals line per category with movements, largest first, with name, amount and share', () => {
    const t = buildMonthView(march, '2026-03').expense.totals;
    expect(t.slice(0, 2).map((r) => [r.category, r.cents, r.percent])).toEqual([
      ['Groceries', 6500, 65],
      ['Restaurant', 3500, 35],
    ]);
    expect(t.every((r) => r.limit === undefined)).toBe(true);
  });

  it('then lists every other active category of the tab at 0 %, in list order', () => {
    const off = CATEGORIES.map((c) => (c.name === 'Water' ? { ...c, enabled: false } : c));
    const t = buildMonthView(march, '2026-03', off).expense.totals;
    const others = t.slice(2).map((r) => r.category);
    expect(others).toEqual(
      CATEGORIES.filter(
        (c) =>
          c.direction === 'expense' &&
          c.name !== 'Water' &&
          c.name !== 'Groceries' &&
          c.name !== 'Restaurant',
      ).map((c) => c.name),
    );
    expect(t.slice(2).every((r) => r.cents === 0 && r.percent === 0)).toBe(true);
  });

  it('puts the limit status on the line of a category that has one', () => {
    const v = buildMonthView(
      [mv('2026-03-02', 'Groceries', 31000), mv('2026-03-03', 'Restaurant', 4000)],
      '2026-03',
      withLimits,
    );
    const byName = Object.fromEntries(v.expense.totals.map((r) => [r.category, r]));
    expect(byName.Groceries).toMatchObject({
      cents: 31000,
      limit: { limitCents: 30000, exceeded: true, overCents: 1000 },
    });
    expect(byName.Restaurant).toMatchObject({ cents: 4000, limit: { exceeded: false } });
  });

  it('lists a category with a limit and nothing spent after the others, at 0 %', () => {
    const v = buildMonthView([mv('2026-03-03', 'Restaurant', 4000)], '2026-03', withLimits);
    const t = v.expense.totals.map((r) => [r.category, r.cents, r.percent]);
    expect(t[0]).toEqual(['Restaurant', 4000, 100]);
    expect(t.slice(1).every(([, cents, percent]) => cents === 0 && percent === 0)).toBe(true);
    expect(v.expense.totals.filter((r) => r.limit).map((r) => r.category)).toEqual([
      'Restaurant',
      'Groceries',
      'Transportation',
    ]);
    expect(v.expense.totals.find((r) => r.category === 'Groceries')?.limit).toMatchObject({
      limitCents: 30000,
      exceeded: false,
      fill: 0,
    });
    expect(v.expense.slices.map((sl) => sl.category)).toEqual(['Restaurant']);
  });

  it('shows a category with a limit even in a month with no movements', () => {
    const v = buildMonthView([], '2026-05', withLimits);
    expect(v.expense.totals.filter((r) => r.limit).map((r) => r.category)).toEqual([
      'Restaurant',
      'Groceries',
      'Transportation',
    ]);
  });

  it('leaves out the limit line of a disabled category', () => {
    const off = withLimits.map((c) => (c.name === 'Groceries' ? { ...c, enabled: false } : c));
    const v = buildMonthView([], '2026-05', off);
    expect(v.expense.totals.map((r) => r.category)).not.toContain('Groceries');
  });

  it('counts only the month in view against a limit', () => {
    const v = buildMonthView(
      [mv('2026-03-02', 'Groceries', 20000), mv('2026-04-02', 'Groceries', 20000)],
      '2026-03',
      withLimits,
    );
    expect(v.expense.totals.find((r) => r.category === 'Groceries')).toMatchObject({
      cents: 20000,
      limit: { exceeded: false },
    });
  });
});

describe('allRows', () => {
  it('lists both types together, newest date first and the latest saved first within a day', () => {
    const rows = allRows(buildMonthView(march, '2026-03'));
    expect(rows.map((r) => [r.date, r.direction])).toEqual([
      ['2026-03-22', 'expense'],
      ['2026-03-05', 'expense'],
      ['2026-03-05', 'expense'],
      ['2026-03-01', 'income'],
    ]);
    // The two movements of the 5th: the one saved later comes first.
    expect(rows[1].id).toBeGreaterThan(rows[2].id);
  });

  it('is empty for a month without movements', () => {
    expect(allRows(buildMonthView([], '2026-03'))).toEqual([]);
  });
});

describe('detailMissing of a row', () => {
  const rowOf = (m: Movement) => buildMonthView([m], '2026-03').expense.rows[0];

  it('is false for a category that takes no detail', () => {
    expect(rowOf(mv('2026-03-05', 'Groceries', 4000)).detailMissing).toBe(false);
  });

  it('is true for a savings expense with no detail, even just created', () => {
    expect(rowOf(mv('2026-03-05', 'Savings', 4000)).detailMissing).toBe(true);
  });

  it('is true for a split that is not finished and false once it adds up', () => {
    const lines = (cents: number) => [{ instrumentId: 1, amountCents: cents, valueCents: null }];
    const withLines = (cents: number): Movement => ({
      ...mv('2026-03-05', 'Investments', 5000),
      detail: { kind: 'investments', accountId: 3, lines: lines(cents) },
    });
    expect(rowOf(withLines(3000)).detailMissing).toBe(true);
    expect(rowOf(withLines(5000)).detailMissing).toBe(false);
  });

  it('is false for a savings expense that names its account', () => {
    const m: Movement = {
      ...mv('2026-03-05', 'Savings', 4000),
      detail: { kind: 'savings', accountId: 1, valueCents: null },
    };
    expect(rowOf(m).detailMissing).toBe(false);
  });
});
