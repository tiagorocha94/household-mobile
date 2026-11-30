import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './categories.ts';
import {
  barLayout,
  firstMonth,
  monthSeries,
  monthsFrom,
  yearSeries,
  yearsWithData,
  niceMax,
  resultKind,
  resultText,
  sumSeries,
} from './series.ts';
import type { Movement } from './types.ts';

let id = 1;
const mv = (date: string, category: string, amountCents: number): Movement => ({
  id: id++,
  date,
  category,
  amountCents,
  note: null,
});

const MONTHS = ['2026-01', '2026-02', '2026-03'];

describe('monthSeries', () => {
  const movements = [
    mv('2026-01-05', 'Salary', 200000),
    mv('2026-01-10', 'Groceries', 30000),
    mv('2026-01-11', 'Restaurant', 5000),
    mv('2026-03-01', 'Bonus', 10000),
    mv('2026-03-02', 'Mortgage', 90000),
    mv('2025-12-31', 'Salary', 999),
    mv('2026-04-01', 'Salary', 999),
  ];

  it('totals income and expenses per month, in the order asked', () => {
    expect(monthSeries(movements, CATEGORIES, MONTHS)).toEqual([
      { period: '2026-01', incomeCents: 200000, expenseCents: 35000, netCents: 165000 },
      { period: '2026-02', incomeCents: 0, expenseCents: 0, netCents: 0 },
      { period: '2026-03', incomeCents: 10000, expenseCents: 90000, netCents: -80000 },
    ]);
    expect(monthSeries(movements, CATEGORIES, [...MONTHS].reverse()).map((r) => r.period)).toEqual([
      '2026-03',
      '2026-02',
      '2026-01',
    ]);
  });

  it('ignores months that were not asked for', () => {
    const only = monthSeries(movements, CATEGORIES, ['2026-02']);
    expect(only).toEqual([{ period: '2026-02', incomeCents: 0, expenseCents: 0, netCents: 0 }]);
  });

  it('counts an unknown category as an expense, like the home screen', () => {
    const [row] = monthSeries([mv('2026-01-03', 'test', 700)], CATEGORIES, ['2026-01']);
    expect(row).toMatchObject({ incomeCents: 0, expenseCents: 700, netCents: -700 });
  });

  it('is all zero without movements', () => {
    expect(monthSeries([], CATEGORIES, MONTHS).every((r) => r.netCents === 0)).toBe(true);
  });
});

describe('yearSeries and yearsWithData', () => {
  const movements = [
    mv('2024-05-01', 'Salary', 1000),
    mv('2024-12-31', 'Groceries', 400),
    mv('2026-01-01', 'Salary', 5000),
    mv('2026-06-01', 'Mortgage', 7000),
  ];

  it('lists only the years that have movements, oldest first', () => {
    expect(yearsWithData(movements)).toEqual(['2024', '2026']);
    expect(yearsWithData([...movements].reverse())).toEqual(['2024', '2026']);
    expect(yearsWithData([])).toEqual([]);
  });

  it('adds up each year', () => {
    expect(yearSeries(movements, CATEGORIES, ['2024', '2026'])).toEqual([
      { period: '2024', incomeCents: 1000, expenseCents: 400, netCents: 600 },
      { period: '2026', incomeCents: 5000, expenseCents: 7000, netCents: -2000 },
    ]);
  });

  it('ignores other years and shows an asked-for year without movements as zero', () => {
    expect(yearSeries(movements, CATEGORIES, ['2025'])).toEqual([
      { period: '2025', incomeCents: 0, expenseCents: 0, netCents: 0 },
    ]);
  });
});

describe('firstMonth and monthsFrom', () => {
  it('finds the month of the earliest movement', () => {
    const list = [
      mv('2026-10-15', 'Salary', 1),
      mv('2025-12-31', 'Groceries', 1),
      mv('2026-01-02', 'Salary', 1),
    ];
    expect(firstMonth(list)).toBe('2025-12');
  });

  it('has no first month without movements', () => {
    expect(firstMonth([])).toBeNull();
  });

  it('drops the months before the first one and keeps the rest', () => {
    const months = ['2026-09', '2026-10', '2026-11'];
    expect(monthsFrom(months, '2026-10')).toEqual(['2026-10', '2026-11']);
    expect(monthsFrom(months, '2026-09')).toEqual(months);
    expect(monthsFrom(months, null)).toEqual(months);
    expect(monthsFrom(months, '2027-01')).toEqual([]);
  });
});

describe('sumSeries and resultKind', () => {
  it('adds the months up', () => {
    const series = monthSeries(
      [mv('2026-01-05', 'Salary', 1000), mv('2026-02-05', 'Groceries', 400)],
      CATEGORIES,
      MONTHS,
    );
    expect(sumSeries(series)).toEqual({
      period: '',
      incomeCents: 1000,
      expenseCents: 400,
      netCents: 600,
    });
  });

  it('names a profit, a loss and an even month', () => {
    expect(resultKind(1)).toBe('profit');
    expect(resultKind(-1)).toBe('loss');
    expect(resultKind(0)).toBe('even');
  });
});

describe('resultText', () => {
  const plain = (s: string) => s.replace(/\s/g, ' ');
  it('puts a sign on a profit or a loss and shows an even result as 0', () => {
    expect(plain(resultText(170000))).toBe('+1 700,00 €');
    expect(plain(resultText(-50000))).toBe('-500,00 €');
    expect(resultText(0)).toBe('0');
  });
  it('shows a single cent', () => {
    expect(plain(resultText(1))).toBe('+0,01 €');
    expect(plain(resultText(-1))).toBe('-0,01 €');
  });
});

describe('niceMax', () => {
  it('has a minimum of 100 € for little or no money', () => {
    expect(niceMax(0)).toBe(10_000);
    expect(niceMax(10_000)).toBe(10_000);
    expect(niceMax(NaN)).toBe(10_000);
    expect(niceMax(0, 0)).toBe(0);
  });

  it('rounds up to the next close round step, so the top hugs the data', () => {
    expect(niceMax(10_001)).toBe(12_000);
    expect(niceMax(100_001)).toBe(120_000);
    expect(niceMax(200_000)).toBe(200_000);
    expect(niceMax(210_000)).toBe(250_000);
    expect(niceMax(240_000)).toBe(250_000);
    expect(niceMax(250_001)).toBe(300_000);
    expect(niceMax(500_001)).toBe(600_000);
    expect(niceMax(850_000)).toBe(1_000_000);
    expect(niceMax(1_234_567)).toBe(1_500_000);
  });

  it('stays within 25 % of the value above the minimum', () => {
    for (const v of [10_001, 150_000, 333_333, 999_999, 5_000_001, 12_345_678]) {
      expect(niceMax(v)).toBeGreaterThanOrEqual(v);
      expect(niceMax(v)).toBeLessThanOrEqual(v * 1.34);
    }
  });
});

describe('barLayout', () => {
  const margin = { left: 40, right: 10, top: 10, bottom: 20 };
  const series = monthSeries(
    [mv('2026-01-05', 'Salary', 200000), mv('2026-01-10', 'Groceries', 100000)],
    CATEGORIES,
    MONTHS,
  );
  const layout = barLayout(series, 250, 130, margin);

  it('has three bars per month, income, expense then balance, left to right', () => {
    expect(layout.bars).toHaveLength(9);
    expect(layout.bars.map((b) => b.kind)).toEqual([
      'income',
      'expense',
      'balance',
      'income',
      'expense',
      'balance',
      'income',
      'expense',
      'balance',
    ]);
    expect(layout.bars[0].x).toBeLessThan(layout.bars[1].x);
    expect(layout.bars[1].x).toBeLessThan(layout.bars[2].x);
    expect(layout.bars[2].x).toBeLessThan(layout.bars[3].x);
    expect(layout.centers).toHaveLength(3);
    expect(layout.centers[0]).toBeLessThan(layout.centers[1]);
  });

  it('scales heights to the round top and sits bars on the baseline', () => {
    expect(layout.topCents).toBe(200_000);
    const plotHeight = 130 - 20 - 10;
    expect(layout.bars[0].height).toBeCloseTo(plotHeight, 10);
    expect(layout.bars[1].height).toBeCloseTo(plotHeight / 2, 10);
    for (const b of layout.bars) expect(b.y + b.height).toBeCloseTo(layout.baselineY, 10);
  });

  it('keeps empty months as zero-height bars and stays inside the plot area', () => {
    expect(layout.bars[3].height).toBe(0);
    for (const b of layout.bars) {
      expect(b.x).toBeGreaterThanOrEqual(layout.plotLeft);
      expect(b.x + b.width).toBeLessThanOrEqual(layout.plotRight);
    }
  });

  it('has grid lines at zero, half and the top', () => {
    expect(layout.ticks.map((t) => t.cents)).toEqual([0, 100_000, 200_000]);
    expect(layout.ticks[0].y).toBe(layout.baselineY);
  });

  it('copes with an empty series', () => {
    const empty = barLayout([], 250, 130, margin);
    expect(empty.bars).toEqual([]);
    expect(empty.topCents).toBe(10_000);
  });

  it('draws the balance of each month as a bar of its own, nothing for an empty month', () => {
    const balances = layout.bars.filter((b) => b.kind === 'balance');
    expect(balances.map((b) => b.cents)).toEqual([100_000, 0, 0]);
    // A profit stands on the baseline, half as high as the top here.
    expect(balances[0].height).toBeCloseTo((130 - 20 - 10) / 2, 10);
    expect(balances[0].y + balances[0].height).toBeCloseTo(layout.baselineY, 10);
    expect(balances[1].height).toBe(0);
  });

  it('centres the three bars of a month on its label', () => {
    const [income, expense, balance] = layout.bars;
    expect(expense.x + expense.width / 2).toBeCloseTo(layout.centers[0], 10);
    expect(income.x + income.width).toBeLessThanOrEqual(expense.x);
    expect(expense.x + expense.width).toBeLessThanOrEqual(balance.x);
  });

  it('makes room below zero when a month ended in a loss', () => {
    const loss = barLayout(
      monthSeries(
        [mv('2026-01-05', 'Salary', 100000), mv('2026-01-10', 'Groceries', 150000)],
        CATEGORIES,
        MONTHS,
      ),
      250,
      130,
      margin,
    );
    expect(loss.topCents).toBe(150_000);
    expect(loss.bottomCents).toBe(-50_000);
    expect(loss.baselineY).toBeLessThan(loss.floorY);
    expect(loss.ticks.map((t) => t.cents)).toEqual([-50_000, 0, 75_000, 150_000]);
    for (const b of loss.bars.filter((b) => b.kind !== 'balance')) {
      expect(b.y + b.height).toBeCloseTo(loss.baselineY, 10);
    }
    // A loss hangs from the baseline, inside the plot.
    const balance = loss.bars.find((b) => b.kind === 'balance')!;
    expect(balance.cents).toBe(-50_000);
    expect(balance.y).toBe(loss.baselineY);
    expect(balance.y + balance.height).toBeLessThanOrEqual(loss.floorY + 1e-9);
  });
});
