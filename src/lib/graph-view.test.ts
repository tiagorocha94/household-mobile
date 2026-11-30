import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './categories.ts';
import {
  graphSeries,
  lastTwelveMonths,
  neighbourYear,
  selectedMonth,
  shownYear,
  yearByCategory,
  yearChoices,
} from './graph-view.ts';
import type { Movement } from './types.ts';

let id = 1;
const mv = (date: string, category: string, amountCents: number): Movement => ({
  id: id++,
  date,
  category,
  amountCents,
  note: null,
});

const movements = [
  mv('2024-05-01', 'Salary', 1000),
  mv('2026-03-02', 'Groceries', 300),
  mv('2026-03-03', 'Salary', 2000),
];

describe('yearChoices', () => {
  it('lists the years that have movements, oldest first', () => {
    expect(yearChoices(movements, 2030)).toEqual([2024, 2026]);
  });

  it('offers only the fallback year when nothing is saved yet', () => {
    expect(yearChoices([], 2026)).toEqual([2026]);
  });
});

describe('shownYear', () => {
  it('keeps the preferred year when it has data', () => {
    expect(shownYear([2024, 2026], 2024)).toBe(2024);
  });

  it('falls back to the latest year with data', () => {
    expect(shownYear([2024, 2026], 2025)).toBe(2026);
    expect(shownYear([2024, 2026], 2030)).toBe(2026);
  });
});

describe('neighbourYear', () => {
  it('moves between the years with data, skipping the ones without', () => {
    expect(neighbourYear([2024, 2026], 2026, -1)).toBe(2024);
    expect(neighbourYear([2024, 2026], 2024, 1)).toBe(2026);
  });

  it('has no neighbour at either end or with a single year', () => {
    expect(neighbourYear([2024, 2026], 2024, -1)).toBeNull();
    expect(neighbourYear([2024, 2026], 2026, 1)).toBeNull();
    expect(neighbourYear([2026], 2026, -1)).toBeNull();
    expect(neighbourYear([2026], 2026, 1)).toBeNull();
  });
});

describe('graphSeries', () => {
  it('gives the twelve months of the year in the year view', () => {
    const series = graphSeries('year', movements, CATEGORIES, 2026, '2026-03');
    expect(series).toHaveLength(12);
    expect(series[0].period).toBe('2026-01');
    expect(series[2]).toMatchObject({ incomeCents: 2000, expenseCents: 300, netCents: 1700 });
  });

  it('starts the year view at the month of the first movement', () => {
    const series = graphSeries('year', movements, CATEGORIES, 2024, '2026-03');
    expect(series[0].period).toBe('2024-05');
    expect(series).toHaveLength(8);
  });

  it('starts the last twelve months at the first movement too', () => {
    const recent = [mv('2026-10-10', 'Groceries', 500)];
    const series = graphSeries('year', recent, CATEGORIES, 2026, '2026-12', 'last12', '2026-12');
    expect(series.map((r) => r.period)).toEqual(['2026-10', '2026-11', '2026-12']);
  });

  it('gives one row per year with data in the years view, oldest first', () => {
    const series = graphSeries('years', movements, CATEGORIES, 2026, '2026-03');
    expect(series.map((r) => r.period)).toEqual(['2024', '2026']);
    expect(series[1]).toMatchObject({ incomeCents: 2000, expenseCents: 300 });
  });

  it('shows the current year alone in the years view when nothing is saved yet', () => {
    const series = graphSeries('years', [], CATEGORIES, 2026, '2026-03');
    expect(series.map((r) => r.period)).toEqual(['2026']);
    expect(series[0].netCents).toBe(0);
  });
});

describe('selectedMonth', () => {
  const months = ['2026-01', '2026-02', '2026-03'];

  it('marks the month that was tapped', () => {
    expect(selectedMonth(months, '2026-02', '2026-03')).toBe('2026-02');
  });

  it('falls back to the home screen month when nothing was tapped', () => {
    expect(selectedMonth(months, null, '2026-03')).toBe('2026-03');
  });

  it('ignores a tapped month that is no longer shown, such as after changing year', () => {
    expect(selectedMonth(months, '2025-12', '2026-01')).toBe('2026-01');
  });

  it('marks nothing when neither is shown', () => {
    expect(selectedMonth(months, null, '2024-05')).toBeNull();
  });
});

describe('yearByCategory', () => {
  const data = [
    mv('2026-01-10', 'Groceries', 300),
    mv('2026-07-02', 'Groceries', 500),
    mv('2026-07-03', 'Restaurant', 200),
    mv('2026-12-31', 'Salary', 4000),
    mv('2025-12-31', 'Groceries', 9999),
    mv('2027-01-01', 'Groceries', 9999),
  ];

  it('adds up the whole year and nothing outside it', () => {
    const view = yearByCategory(data, CATEGORIES, 2026);
    expect(view.expense.totalCents).toBe(1000);
    expect(view.income.totalCents).toBe(4000);
    expect(view.expense.slices.map((s) => [s.category, s.cents])).toEqual([
      ['Groceries', 800],
      ['Restaurant', 200],
    ]);
  });

  it('shows no limits, which are monthly', () => {
    const limited = CATEGORIES.map((c) =>
      c.name === 'Groceries' || c.name === 'Water' ? { ...c, monthlyLimitCents: 100 } : c,
    );
    const view = yearByCategory(data, limited, 2026);
    expect(view.expense.totals.every((row) => row.limit === undefined)).toBe(true);
    expect(view.expense.totals.map((row) => row.category)).not.toContain('Water');
  });

  it('is empty for a year without movements', () => {
    const view = yearByCategory(data, CATEGORIES, 2020);
    expect(view.expense.totals).toEqual([]);
    expect(view.income.rows).toEqual([]);
  });
});

describe('lastTwelveMonths', () => {
  it('ends with the given month and crosses the year', () => {
    const months = lastTwelveMonths('2026-11');
    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2025-12');
    expect(months[11]).toBe('2026-11');
  });

  it('is a full chart even in January', () => {
    expect(lastTwelveMonths('2026-01')[0]).toBe('2025-02');
  });
});

describe('graphSeries over the last 12 months', () => {
  it('counts the twelve months up to now, whatever year is picked', () => {
    const rows = graphSeries('year', movements, CATEGORIES, 2024, '2026-03', 'last12', '2026-04');
    expect(rows.map((r) => r.period)[0]).toBe('2025-05');
    expect(rows[11].period).toBe('2026-04');
    expect(rows[10]).toMatchObject({ period: '2026-03', incomeCents: 2000, expenseCents: 300 });
  });
});
