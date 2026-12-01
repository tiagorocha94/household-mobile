import { describe, expect, it } from 'vitest';
import type { AccountsSnapshot, Credit, InvestmentAccount } from './accounts.ts';
import { dueMonthOf, ownershipOf, totalsOf, valueMonthOf } from './accounts-view.ts';

const instrument = (id: number, month: string | null) => ({
  id,
  name: `I${id}`,
  type: 'etf',
  allocatedCents: 0,
  currentValueCents: 0,
  lastSnapshotMonth: month,
});
const account = (instruments: ReturnType<typeof instrument>[]): InvestmentAccount => ({
  id: 1,
  name: 'A',
  owner: null,
  currentValueCents: 500,
  instruments,
});
const credit = (id: number, status: string, outstanding: number): Credit => ({
  id,
  name: `C${id}`,
  status,
  expectedDay: 5,
  outstandingPrincipalCents: outstanding,
  progressPct: 0,
  lastPaymentMonth: null,
});

describe('ownershipOf', () => {
  it('says whose an account is', () => {
    expect(ownershipOf('alice', 'alice')).toBe('yours');
    expect(ownershipOf('bob', 'alice')).toBe('other');
    expect(ownershipOf(null, 'alice')).toBe('household');
    expect(ownershipOf('alice', null)).toBe('other');
    expect(ownershipOf('Alice', 'alice')).toBe('yours');
  });
});

describe('valueMonthOf', () => {
  it('is the latest month with a value, or null', () => {
    expect(valueMonthOf(account([instrument(1, '2026-09'), instrument(2, '2026-10')]))).toBe(
      '2026-10',
    );
    expect(valueMonthOf(account([instrument(1, null)]))).toBeNull();
    expect(valueMonthOf(account([]))).toBeNull();
  });
});

describe('totalsOf and dueMonthOf', () => {
  const snapshot: AccountsSnapshot = {
    readAt: '2026-11-08T12:00:00.000Z',
    savings: [
      {
        id: 1,
        name: 'S',
        owner: null,
        targetCents: null,
        progressPct: 0,
        balanceCents: 300,
        lastSnapshotMonth: null,
      },
      {
        id: 2,
        name: 'T',
        owner: 'bob',
        targetCents: null,
        progressPct: 0,
        balanceCents: 200,
        lastSnapshotMonth: null,
      },
    ],
    goals: [],
    investments: [account([]), { ...account([]), id: 2, currentValueCents: 700 }],
    credits: [credit(1, 'active', 9000), credit(2, 'paid_off', 0), credit(3, 'active', 1000)],
    due: [
      { id: 3, name: 'C3', month: '2026-11', expectedDay: 5, principalCents: 0, interestCents: 0 },
    ],
  };

  it('adds up what is saved, invested and still to pay (not counting paid off credits)', () => {
    expect(totalsOf(snapshot)).toEqual({
      savingsCents: 500,
      investmentsCents: 1200,
      creditsCents: 10000,
    });
  });

  it('finds the month a credit is waiting for', () => {
    expect(dueMonthOf(snapshot.credits[2], snapshot)).toBe('2026-11');
    expect(dueMonthOf(snapshot.credits[0], snapshot)).toBeNull();
  });
});
