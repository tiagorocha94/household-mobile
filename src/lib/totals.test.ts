import { describe, expect, it } from 'vitest';
import { pieShares, totalsByCategory, totalsByDirection } from './totals.ts';
import type { CategoryRef, Movement } from './types.ts';

const categories: CategoryRef[] = [
  { name: 'dining', direction: 'expense' },
  { name: 'groceries', direction: 'expense' },
  { name: 'rent', direction: 'expense' },
  { name: 'refunds', direction: 'income' },
  { name: 'salary', direction: 'income' },
];

let nextId = 1;
const mv = (date: string, category: string, amountCents: number): Movement => ({
  id: nextId++,
  date,
  category,
  amountCents,
  note: null,
});

const data: Movement[] = [
  mv('2026-03-01', 'salary', 240000),
  mv('2026-03-02', 'refunds', 1500),
  mv('2026-03-03', 'groceries', 4000),
  mv('2026-03-04', 'groceries', 2500),
  mv('2026-03-05', 'dining', 3500),
  mv('2026-03-06', 'rent', 80000),
  mv('2026-04-01', 'salary', 999),
  mv('2026-02-28', 'dining', 888),
];

describe('totalsByDirection', () => {
  it('sums the month per direction', () => {
    expect(totalsByDirection(data, categories, '2026-03')).toEqual({
      income: 241500,
      expense: 90000,
    });
  });

  it('is zero for an empty month', () => {
    expect(totalsByDirection(data, categories, '2026-05')).toEqual({ income: 0, expense: 0 });
  });

  it('throws on a movement with an unknown category', () => {
    expect(() => totalsByDirection([mv('2026-03-01', 'nope', 1)], categories, '2026-03')).toThrow(
      /unknown category/,
    );
  });
});

describe('totalsByCategory', () => {
  it('sums per category, largest first, leaving out empty categories', () => {
    expect(totalsByCategory(data, categories, '2026-03', 'expense')).toEqual([
      { category: 'rent', cents: 80000 },
      { category: 'groceries', cents: 6500 },
      { category: 'dining', cents: 3500 },
    ]);
    expect(totalsByCategory(data, categories, '2026-03', 'income')).toEqual([
      { category: 'salary', cents: 240000 },
      { category: 'refunds', cents: 1500 },
    ]);
  });

  it('breaks ties by name', () => {
    const tie = [mv('2026-03-01', 'rent', 100), mv('2026-03-01', 'dining', 100)];
    expect(totalsByCategory(tie, categories, '2026-03', 'expense').map((t) => t.category)).toEqual([
      'dining',
      'rent',
    ]);
  });
});

describe('pieShares', () => {
  it('has no shares without a total', () => {
    expect(pieShares([])).toEqual([]);
  });

  it('gives one slice the whole pie', () => {
    expect(pieShares([{ category: 'rent', cents: 5 }])).toEqual([
      { category: 'rent', cents: 5, percent: 100, fraction: 1 },
    ]);
  });

  it('adds up to exactly 100 percent and to the total, even with rounding', () => {
    const thirds = pieShares([
      { category: 'a', cents: 100 },
      { category: 'b', cents: 100 },
      { category: 'c', cents: 100 },
    ]);
    expect(thirds.map((s) => s.percent)).toEqual([34, 33, 33]);
    expect(thirds.reduce((sum, s) => sum + s.percent, 0)).toBe(100);

    const shares = pieShares(totalsByCategory(data, categories, '2026-03', 'expense'));
    expect(shares.reduce((sum, s) => sum + s.percent, 0)).toBe(100);
    expect(shares.reduce((sum, s) => sum + s.cents, 0)).toBe(90000);
    expect(shares.reduce((sum, s) => sum + s.fraction, 0)).toBeCloseTo(1, 10);
  });

  it('keeps a tiny slice at 0 percent rather than inventing one', () => {
    const shares = pieShares([
      { category: 'big', cents: 100000 },
      { category: 'tiny', cents: 1 },
    ]);
    expect(shares.map((s) => s.percent)).toEqual([100, 0]);
  });
});
