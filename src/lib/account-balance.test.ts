import { describe, expect, it } from 'vitest';
import { balanceAfter, balanceAge, unsentEffect } from './account-balance.ts';

describe('balanceAge', () => {
  const now = new Date(2026, 10, 16, 9, 40);

  it('says nothing for a figure read today, even a minute ago or in the future', () => {
    expect(balanceAge(new Date(2026, 10, 16, 0, 1).toISOString(), now)).toEqual({ kind: 'today' });
    expect(balanceAge(new Date(2026, 10, 16, 23, 59).toISOString(), now)).toEqual({
      kind: 'today',
    });
  });

  it('counts calendar days, not hours', () => {
    expect(balanceAge(new Date(2026, 10, 15, 23, 59).toISOString(), now)).toEqual({
      kind: 'yesterday',
    });
    expect(balanceAge(new Date(2026, 10, 12, 8, 0).toISOString(), now)).toEqual({
      kind: 'days',
      days: 4,
    });
  });

  it('treats a time that is not a time as today', () => {
    expect(balanceAge('nope', now)).toEqual({ kind: 'today' });
  });
});

describe('unsentEffect', () => {
  const directionOf = (c: string) =>
    c === 'Salary' ? ('income' as const) : c === 'Groceries' ? ('expense' as const) : undefined;

  it('adds incomes and takes off expenses dated up to the month', () => {
    const effect = unsentEffect(
      [
        { date: '2026-11-10', category: 'Groceries', amountCents: 4500 },
        { date: '2026-11-12', category: 'Salary', amountCents: 10000 },
        { date: '2026-10-30', category: 'Groceries', amountCents: 500 },
      ],
      3,
      '2026-11',
      directionOf,
    );
    expect(effect).toEqual({ unsent: 3, netCents: 5000, differs: false });
  });

  it('leaves out movements dated after the month, and does not count them', () => {
    const effect = unsentEffect(
      [{ date: '2026-12-01', category: 'Groceries', amountCents: 4500 }],
      1,
      '2026-11',
      directionOf,
    );
    expect(effect).toEqual({ unsent: 0, netCents: 0, differs: false });
  });

  it('says the figure may differ when more operations wait than there are new movements', () => {
    const effect = unsentEffect(
      [{ date: '2026-11-10', category: 'Groceries', amountCents: 4500 }],
      2,
      '2026-11',
      directionOf,
    );
    expect(effect).toEqual({ unsent: 1, netCents: -4500, differs: true });
  });
});

describe('balanceAfter', () => {
  const expense = { direction: 'expense' as const, amountCents: 4500, date: '2026-11-15' };

  it('takes an expense off and adds an income', () => {
    expect(balanceAfter(184210, '2026-11', expense, null)).toBe(179710);
    expect(balanceAfter(184210, '2026-11', { ...expense, direction: 'income' }, null)).toBe(188710);
  });

  it('shows only the change when editing', () => {
    expect(balanceAfter(179710, '2026-11', { ...expense, amountCents: 5000 }, expense)).toBe(
      179210,
    );
    expect(balanceAfter(179710, '2026-11', { ...expense, direction: 'income' }, expense)).toBe(
      188710,
    );
  });

  it('ignores a movement dated after the month, and counts one moved into it', () => {
    const later = { ...expense, date: '2026-12-02' };
    expect(balanceAfter(184210, '2026-11', later, null)).toBe(184210);
    expect(balanceAfter(184210, '2026-11', expense, later)).toBe(179710);
    expect(balanceAfter(184210, '2026-11', later, expense)).toBe(188710);
  });
});
