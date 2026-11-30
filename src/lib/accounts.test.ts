import { describe, expect, it } from 'vitest';
import { choiceOf, payableCredits, sameUser, usableAccounts, usableBy } from './accounts.ts';

describe('usableBy', () => {
  it('allows the person own accounts and the household ones, not other people', () => {
    expect(usableBy('tiago', 'tiago')).toBe(true);
    expect(usableBy(null, 'tiago')).toBe(true);
    expect(usableBy('marina', 'tiago')).toBe(false);
  });

  it('ignores case and surrounding spaces when comparing the names', () => {
    expect(usableBy('Tiago', 'tiago')).toBe(true);
    expect(usableBy('tiago', 'Tiago ')).toBe(true);
    expect(usableBy('Marina', 'tiago')).toBe(false);
  });
});

describe('sameUser', () => {
  it('compares names without case or surrounding spaces', () => {
    expect(sameUser('Tiago', 'tiago')).toBe(true);
    expect(sameUser(' tiago', 'TIAGO ')).toBe(true);
    expect(sameUser('tiago', 'tiago2')).toBe(false);
  });
});

describe('usableAccounts', () => {
  it('lists only what the person can use, in order', () => {
    const accounts = [
      { id: 1, owner: 'marina' },
      { id: 2, owner: null },
      { id: 3, owner: 'tiago' },
    ];
    expect(usableAccounts(accounts, 'tiago').map((a) => a.id)).toEqual([2, 3]);
  });
});

describe('choiceOf', () => {
  it('selects and locks the only option', () => {
    expect(choiceOf(['CGD'])).toEqual({ options: ['CGD'], only: 'CGD', locked: true });
  });

  it('leaves several options, or none, to the person', () => {
    expect(choiceOf(['a', 'b'])).toEqual({ options: ['a', 'b'], only: null, locked: false });
    expect(choiceOf([])).toEqual({ options: [], only: null, locked: false });
  });
});

describe('payableCredits', () => {
  it('leaves out a credit that is paid off', () => {
    const credits = [
      {
        id: 1,
        name: 'A',
        status: 'active',
        expectedDay: null,
        outstandingPrincipalCents: 1,
        progressPct: 0,
        lastPaymentMonth: null,
      },
      {
        id: 2,
        name: 'B',
        status: 'paid_off',
        expectedDay: null,
        outstandingPrincipalCents: 0,
        progressPct: 100,
        lastPaymentMonth: '2026-10',
      },
    ];
    expect(payableCredits(credits).map((c) => c.id)).toEqual([1]);
  });
});
