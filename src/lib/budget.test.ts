import { describe, expect, it } from 'vitest';
import { groupColor, planView, spentView, type Budget, type BudgetGroup } from './budget.ts';

const group = (name: string, percent: number, spent: number, over: Partial<BudgetGroup> = {}) => ({
  name,
  percent,
  budgetCents: 0,
  spentCents: spent,
  leftCents: 0,
  categories: [],
  ...over,
});

function budget(income: number, groups: BudgetGroup[]): Budget {
  const expense = groups.reduce((sum, g) => sum + g.spentCents, 0);
  return {
    month: '2026-11',
    incomeCents: income,
    expenseCents: expense,
    netCents: income - expense,
    groups,
    months: ['2026-11'],
  };
}

describe('spentView', () => {
  const november = budget(385000, [
    group('Essential', 60, 189000),
    group('Investment', 20, 77000),
    group('Goals & Savings', 10, 29000),
    group('Fun', 10, 43900),
  ]);

  it('shows the leftover in grey after the groups, as shares of the income', () => {
    const view = spentView(november);
    expect(view.base).toBe('income');
    expect(view.leftoverCents).toBe(46100);
    expect(view.overCents).toBe(0);
    expect(view.rows.map((r) => [r.kind, r.percent])).toEqual([
      ['group', 49],
      ['group', 20],
      ['group', 8],
      ['group', 11],
      ['leftover', 12],
    ]);
    const last = view.slices[view.slices.length - 1];
    expect(last.color).toBe('var(--leftover)');
    expect(view.slices.reduce((sum, s) => sum + s.fraction, 0)).toBeCloseTo(1, 10);
  });

  it('uses the spending as the ring, with no grey, when it is higher than the income', () => {
    const view = spentView(
      budget(320000, [group('Essential', 60, 205000), group('Fun', 40, 152000)]),
    );
    expect(view.overCents).toBe(37000);
    expect(view.leftoverCents).toBe(0);
    expect(view.slices.map((s) => s.color)).not.toContain('var(--leftover)');
    expect(view.slices.reduce((sum, s) => sum + s.fraction, 0)).toBeCloseTo(1, 10);
    const over = view.rows[view.rows.length - 1];
    expect(over).toMatchObject({ kind: 'over', cents: 37000, percent: 12 });
    expect(view.rows.filter((r) => r.kind === 'group').map((r) => r.percent)).toEqual([64, 48]);
  });

  it('has shares of the spending, and no leftover or over row, without income', () => {
    const view = spentView(
      budget(0, [
        group('Essential', 60, 64000),
        group('Investment', 20, 20000),
        group('Goals & Savings', 10, 0),
        group('Fun', 10, 40000),
      ]),
    );
    expect(view.base).toBe('spending');
    expect(view.empty).toBe(false);
    expect(view.rows.map((r) => r.kind)).toEqual(['group', 'group', 'group', 'group']);
    expect(view.rows.map((r) => r.percent)).toEqual([52, 16, 0, 32]);
    // A group that spent nothing has no slice.
    expect(view.slices.map((s) => s.category)).toEqual(['Essential', 'Investment', 'Fun']);
  });

  it('is a whole grey ring when there is income and nothing was spent', () => {
    const view = spentView(budget(100000, [group('Essential', 100, 0)]));
    expect(view.leftoverCents).toBe(100000);
    expect(view.slices).toEqual([{ category: '', color: 'var(--leftover)', fraction: 1 }]);
  });

  it('is empty when nothing was earned or spent', () => {
    const view = spentView(budget(0, [group('Essential', 100, 0)]));
    expect(view.empty).toBe(true);
    expect(view.slices).toEqual([]);
  });

  it('has no leftover row when the spending equals the income', () => {
    const view = spentView(budget(50000, [group('Essential', 100, 50000)]));
    expect(view.leftoverCents).toBe(0);
    expect(view.overCents).toBe(0);
    expect(view.rows.map((r) => r.kind)).toEqual(['group']);
  });
});

describe('planView', () => {
  it('compares each group with its plan, flagging the ones over or on it', () => {
    const rows = planView(
      budget(385000, [
        group('Essential', 60, 189000, { budgetCents: 231000, leftCents: 42000 }),
        group('Investment', 20, 77000, { budgetCents: 77000, leftCents: 0 }),
        group('Fun', 10, 43900, { budgetCents: 38500, leftCents: -5400 }),
      ]),
    );
    expect(rows?.map((r) => [r.spentPercent, r.over, r.onPlan])).toEqual([
      [82, false, false],
      [100, false, true],
      [114, true, false],
    ]);
    // A bar never goes past full.
    expect(rows?.map((r) => Math.round(r.fill * 100))).toEqual([82, 100, 100]);
  });

  it('has no plan without income', () => {
    expect(planView(budget(0, [group('Essential', 100, 5000)]))).toBeNull();
  });
});

describe('groupColor', () => {
  it('gives each group a palette colour by position and repeats after six', () => {
    expect(groupColor(0)).toBe('var(--group-1)');
    expect(groupColor(5)).toBe('var(--group-6)');
    expect(groupColor(6)).toBe('var(--group-1)');
  });
});
