import { describe, expect, it } from 'vitest';
import { parseAppLink } from './app-link.ts';

describe('parseAppLink', () => {
  it('reads the notification of a recurring movement waiting to be confirmed', () => {
    expect(parseAppLink('cashflow://pending/42/2026-11-30')).toEqual({
      kind: 'pending',
      target: { recurringId: 42, dueDate: '2026-11-30' },
    });
  });

  it('reads the notification of automatic movements', () => {
    expect(parseAppLink('cashflow://automatic/2026-11-30')).toEqual({
      kind: 'automatic',
      date: '2026-11-30',
    });
  });

  it('reads the two reminders', () => {
    expect(parseAppLink('cashflow://reminder/details/2026-11')).toEqual({
      kind: 'reminder',
      target: { kind: 'details', month: '2026-11' },
    });
    expect(parseAppLink('cashflow://reminder/snapshot/12')).toEqual({
      kind: 'reminder',
      target: { kind: 'snapshot', movementId: 12 },
    });
  });

  it('reads the widget links', () => {
    expect(parseAppLink('cashflow://widget/add-expense')).toEqual({
      kind: 'widget',
      direction: 'expense',
      goals: false,
    });
    expect(parseAppLink('cashflow://widget/add-income')).toEqual({
      kind: 'widget',
      direction: 'income',
      goals: false,
    });
    expect(parseAppLink('cashflow://widget/goals')).toEqual({
      kind: 'widget',
      direction: null,
      goals: true,
    });
  });

  it('asks for nothing when the link is not one of them', () => {
    for (const url of [
      '',
      'not a url',
      'https://example.com/pending/1/2026-11-30',
      'cashflow://x',
    ]) {
      expect(parseAppLink(url), url).toEqual({ kind: 'none' });
    }
  });
});
