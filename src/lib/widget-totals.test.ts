import { describe, expect, it } from 'vitest';
import { compareMonths } from './compare.ts';
import { formatWidgetTotals, widgetComparison } from './widget-totals.ts';
import type { Movement } from './types.ts';

describe('formatWidgetTotals', () => {
  it('formats expense, income, and positive balance in Portuguese currency style', () => {
    expect(formatWidgetTotals({ expense: 123456, income: 210000 }, false, 'Hidden')).toEqual({
      expense: '1\u00a0234,56\u00a0€',
      income: '2\u00a0100,00\u00a0€',
      balance: '+865,44 €',
      balanceSign: 'positive',
    });
  });

  it('shows a minus sign when expenses exceed income', () => {
    expect(formatWidgetTotals({ expense: 210000, income: 123456 }, false, 'Hidden').balance).toBe(
      '−865,44 €',
    );
  });

  it('shows a zero balance without a sign', () => {
    expect(formatWidgetTotals({ expense: 10000, income: 10000 }, false, 'Hidden').balance).toBe(
      '0,00 €',
    );
  });

  it('hides all three amounts using the localized hidden label', () => {
    expect(formatWidgetTotals({ expense: 123456, income: 210000 }, true, 'Oculto')).toEqual({
      expense: 'Oculto',
      income: 'Oculto',
      balance: 'Oculto',
      balanceSign: 'none',
    });
  });
});

describe('widgetComparison', () => {
  const food = { name: 'Food', direction: 'expense' as const };
  const move = (date: string, amountCents: number): Movement =>
    ({ date, amountCents, category: 'Food' }) as Movement;

  const compare = (now: Movement[], before: Movement[]) =>
    compareMonths(now, before, '2026-11', [food], '2026-11-16');

  it('says how much less was spent than the same days of the month before', () => {
    const line = widgetComparison(
      compare([move('2026-11-03', 10000)], [move('2026-10-03', 18600)]),
      false,
    );
    expect(line).toBe('86,00 € less spent than 1–16 Oct');
  });

  it('says how much more was spent', () => {
    const line = widgetComparison(
      compare([move('2026-11-03', 20000)], [move('2026-10-03', 18600)]),
      false,
    );
    expect(line).toBe('14,00 € more spent than 1–16 Oct');
  });

  it('says it is the same, and says nothing for new, none or unknown', () => {
    expect(
      widgetComparison(compare([move('2026-11-03', 100)], [move('2026-10-03', 100)]), false),
    ).toBe('Spending the same as 1–16 Oct');
    expect(widgetComparison(compare([move('2026-11-03', 100)], []), false)).toBe('');
    expect(widgetComparison(compare([], []), false)).toBe('');
    expect(widgetComparison(null, false)).toBe('');
  });

  it('says nothing while amounts are hidden', () => {
    const c = compare([move('2026-11-03', 10000)], [move('2026-10-03', 18600)]);
    expect(widgetComparison(c, true)).toBe('');
  });
});
