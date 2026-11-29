import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './categories.ts';
import {
  categoryBarLayout,
  categoryRows,
  categorySeries,
  categoryStats,
  changeTone,
  defaultCategory,
  splitCategories,
} from './category-view.ts';
import type { Movement } from './types.ts';

let id = 1;
const mv = (date: string, category: string, amountCents: number): Movement => ({
  id: id++,
  date,
  category,
  amountCents,
  note: null,
});

const months = ['2026-01', '2026-02', '2026-03', '2026-04'];

describe('categorySeries', () => {
  it('adds up one category per month, with zero for quiet months', () => {
    const data = [
      mv('2026-01-05', 'Groceries', 300),
      mv('2026-01-20', 'Groceries', 200),
      mv('2026-03-02', 'Groceries', 100),
      mv('2026-03-03', 'Water', 999),
      mv('2025-12-31', 'Groceries', 999),
    ];
    expect(categorySeries(data, 'Groceries', months).map((r) => r.cents)).toEqual([500, 0, 100, 0]);
  });
});

describe('categoryRows', () => {
  const series = [
    { period: '2026-01', cents: 1000 },
    { period: '2026-02', cents: 1500 },
    { period: '2026-03', cents: 0 },
    { period: '2026-04', cents: 400 },
  ];

  it('compares each month with the one before, and the first has nothing to compare', () => {
    const rows = categoryRows(series, '2026-12');
    expect(rows.map((r) => r.changePercent)).toEqual([null, 50, -100, null]);
  });

  it('leaves the months to come without a percentage', () => {
    const rows = categoryRows(series, '2026-02');
    expect(rows.map((r) => r.changePercent)).toEqual([null, null, null, null]);
  });

  it('leaves the month that is not over without a percentage', () => {
    const rows = categoryRows(series, '2026-02');
    expect(rows[1]).toMatchObject({ open: true, changePercent: null });
  });
});

describe('categoryStats', () => {
  it('averages the months that are over and totals them all', () => {
    const series = [
      { period: '2026-01', cents: 1000 },
      { period: '2026-02', cents: 2000 },
      { period: '2026-03', cents: 500 },
    ];
    expect(categoryStats(series, '2026-03')).toEqual({ totalCents: 3500, averageCents: 1500 });
  });

  it('counts quiet months in the average but not months to come', () => {
    const series = [
      { period: '2026-01', cents: 1000 },
      { period: '2026-02', cents: 0 },
      { period: '2026-03', cents: 700 },
      { period: '2026-04', cents: 0 },
    ];
    expect(categoryStats(series, '2026-03').averageCents).toBe(500);
  });

  it('has no average before any month is over', () => {
    expect(categoryStats([{ period: '2026-05', cents: 5 }], '2026-05').averageCents).toBeNull();
  });
});

describe('changeTone', () => {
  it('is worse when an expense grows and better when an income grows', () => {
    expect(changeTone(20, 'expense')).toBe('worse');
    expect(changeTone(-20, 'expense')).toBe('better');
    expect(changeTone(20, 'income')).toBe('better');
    expect(changeTone(-20, 'income')).toBe('worse');
    expect(changeTone(0, 'expense')).toBe('flat');
  });
});

describe('splitCategories and defaultCategory', () => {
  const some = CATEGORIES.map((c) => (c.name === 'Restaurant' ? { ...c, enabled: false } : c));

  it('keeps switched-off categories apart, per direction', () => {
    const split = splitCategories(some, 'expense');
    expect(split.switchedOff.map((c) => c.name)).toEqual(['Restaurant']);
    expect(split.active.map((c) => c.name)).not.toContain('Restaurant');
    expect(splitCategories(some, 'income').switchedOff).toEqual([]);
  });

  it('starts on the first expense category that is in use', () => {
    expect(defaultCategory(CATEGORIES)).toBe('Restaurant');
    expect(defaultCategory(some)).toBe('Mortgage');
  });

  it('has none without categories', () => {
    expect(defaultCategory([])).toBeNull();
  });
});

describe('categoryBarLayout', () => {
  const margin = { left: 50, right: 10, top: 10, bottom: 20 };

  it('puts one bar per month on a common scale, with the average line', () => {
    const series = [
      { period: '2026-01', cents: 20000 },
      { period: '2026-02', cents: 10000 },
    ];
    const layout = categoryBarLayout(series, 15000, 360, 200, margin);
    expect(layout.bars).toHaveLength(2);
    expect(layout.bars[0].height).toBeCloseTo(layout.bars[1].height * 2);
    expect(layout.bars[0].y + layout.bars[0].height).toBeCloseTo(layout.floorY);
    expect(layout.averageY).toBeGreaterThan(layout.bars[0].y);
    expect(layout.averageY).toBeLessThan(layout.bars[1].y);
  });

  it('has no average line without an average, and a flat floor for an empty year', () => {
    const layout = categoryBarLayout([{ period: '2026-01', cents: 0 }], null, 360, 200, margin);
    expect(layout.averageY).toBeNull();
    expect(layout.bars[0].height).toBe(0);
  });
});
