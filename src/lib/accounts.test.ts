import { describe, expect, it } from 'vitest';
import { choiceOf, payableCredits, sameUser, usableAccounts, usableBy } from './accounts.ts';

describe('usableBy', () => {
  it('allows the person own accounts and the household ones, not other people', () => {
    expect(usableBy('alice', 'alice')).toBe(true);
    expect(usableBy(null, 'alice')).toBe(true);
    expect(usableBy('bob', 'alice')).toBe(false);
  });

  it('ignores case and surrounding spaces when comparing the names', () => {
    expect(usableBy('Alice', 'alice')).toBe(true);
    expect(usableBy('alice', 'Alice ')).toBe(true);
    expect(usableBy('Bob', 'alice')).toBe(false);
  });
});

describe('sameUser', () => {
  it('compares names without case or surrounding spaces', () => {
    expect(sameUser('Alice', 'alice')).toBe(true);
    expect(sameUser(' alice', 'ALICE ')).toBe(true);
    expect(sameUser('alice', 'alice2')).toBe(false);
  });
});

describe('usableAccounts', () => {
  it('lists only what the person can use, in order', () => {
    const accounts = [
      { id: 1, owner: 'bob' },
      { id: 2, owner: null },
      { id: 3, owner: 'alice' },
    ];
    expect(usableAccounts(accounts, 'alice').map((a) => a.id)).toEqual([2, 3]);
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
        totalPaidCents: null,
      },
      {
        id: 2,
        name: 'B',
        status: 'paid_off',
        expectedDay: null,
        outstandingPrincipalCents: 0,
        progressPct: 100,
        lastPaymentMonth: '2026-10',
        totalPaidCents: null,
      },
    ];
    expect(payableCredits(credits).map((c) => c.id)).toEqual([1]);
  });
});
