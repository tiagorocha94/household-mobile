import { describe, expect, it } from 'vitest';
import { CATEGORIES, categoryLook, findCategory, UNKNOWN_CATEGORY } from './categories.ts';

describe('categories', () => {
  it('has unique, non-empty, trimmed names (the server rejects duplicates)', () => {
    const names = CATEGORIES.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) {
      expect(n).toBe(n.trim());
      expect(n.length).toBeGreaterThan(0);
      expect(n).not.toMatch(/[,"\n]/);
    }
  });

  it('has valid colours and positive limits', () => {
    for (const c of CATEGORIES) {
      expect(c.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      if (c.monthlyLimitCents !== undefined) {
        expect(Number.isSafeInteger(c.monthlyLimitCents) && c.monthlyLimitCents > 0).toBe(true);
      }
    }
  });

  it("is the household's list, in order, with the right directions", () => {
    expect(CATEGORIES.filter((c) => c.direction === 'expense').map((c) => c.name)).toEqual([
      'Restaurant',
      'Mortgage',
      'Insurance',
      'Security',
      'Water',
      'Electricity',
      'Groceries',
      'Health',
      'Telecom',
      'Investments',
      'Objectives',
      'Savings',
      'Leisure',
      'Bank Fees',
      'Transportation',
      'Education',
      'Gifts',
      'Miscellaneous',
    ]);
    expect(CATEGORIES.filter((c) => c.direction === 'income').map((c) => c.name)).toEqual([
      'Salary',
      'Interest',
      'Bonus',
      'Meal Allowance',
      'Gift',
      'Others',
    ]);
  });

  it('finds a category by exact name only', () => {
    expect(findCategory('Mortgage')?.direction).toBe('expense');
    expect(findCategory('Salary')?.direction).toBe('income');
    expect(findCategory('Others')?.direction).toBe('income');
    expect(findCategory('mortgage')).toBeUndefined();
    expect(findCategory('nope')).toBeUndefined();
  });
});

describe('categoryLook', () => {
  it("prefers the phone's list, where the choices (colour, limit) are applied", () => {
    const mine = [{ ...CATEGORIES[0], color: '#000000' }];
    expect(categoryLook(CATEGORIES[0].name, mine).color).toBe('#000000');
  });

  it('falls back to the built-in category when the phone list does not have it', () => {
    expect(categoryLook('Groceries', [])).toBe(findCategory('Groceries'));
  });

  it('shows the unknown category, with its own name, for a name that has left the list', () => {
    expect(categoryLook('Old name', CATEGORIES)).toEqual({
      ...UNKNOWN_CATEGORY,
      name: 'Old name',
      direction: 'expense',
    });
  });
});
