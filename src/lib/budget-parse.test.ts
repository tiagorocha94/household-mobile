import { describe, expect, it } from 'vitest';
import { parseBudget, parseStoredBudget } from './budget-parse.ts';

const valid = () => ({
  month: '2026-11',
  incomeCents: 385000,
  expenseCents: 338900,
  netCents: 46100,
  months: ['2026-11', '2026-10'],
  byGroup: [
    {
      name: 'Essential',
      percent: 60,
      budgetCents: 231000,
      spentCents: 189000,
      leftCents: 42000,
      categories: [{ name: 'Groceries', totalCents: 120000, categoryId: 3, direction: 'expense' }],
    },
  ],
});

describe('parseBudget', () => {
  it('reads what the server sends and ignores the fields it does not need', () => {
    expect(parseBudget(valid())).toEqual({
      month: '2026-11',
      incomeCents: 385000,
      expenseCents: 338900,
      netCents: 46100,
      months: ['2026-11', '2026-10'],
      groups: [
        {
          name: 'Essential',
          percent: 60,
          budgetCents: 231000,
          spentCents: 189000,
          leftCents: 42000,
          categories: [{ name: 'Groceries', totalCents: 120000 }],
        },
      ],
    });
  });

  it('accepts a month with no groups and no months', () => {
    expect(parseBudget({ ...valid(), byGroup: [], months: [] })).toMatchObject({
      groups: [],
      months: [],
    });
  });

  it('refuses anything that does not look right', () => {
    expect(parseBudget(null)).toBeNull();
    expect(parseBudget([])).toBeNull();
    expect(parseBudget({ ...valid(), month: '2026-13' })).toBeNull();
    expect(parseBudget({ ...valid(), incomeCents: 1.5 })).toBeNull();
    expect(parseBudget({ ...valid(), netCents: '5' })).toBeNull();
    expect(parseBudget({ ...valid(), byGroup: null })).toBeNull();
    expect(parseBudget({ ...valid(), months: ['2026-11', 'x'] })).toBeNull();
    const badGroup = valid();
    badGroup.byGroup[0].spentCents = '1' as unknown as number;
    expect(parseBudget(badGroup)).toBeNull();
    const badCategory = valid();
    badCategory.byGroup[0].categories = [{ name: 1 } as never];
    expect(parseBudget(badCategory)).toBeNull();
  });
});

describe('parseStoredBudget', () => {
  it('reads back what parseBudget produced', () => {
    const budget = parseBudget(valid());
    expect(parseStoredBudget(JSON.parse(JSON.stringify(budget)))).toEqual(budget);
    expect(parseStoredBudget({ ...budget, groups: 'x' })).toBeNull();
    expect(parseStoredBudget(5)).toBeNull();
  });
});
