import { describe, expect, it } from 'vitest';
import type { AccountsSnapshot, Credit, InvestmentAccount } from './accounts.ts';
import {
  addedOf,
  dueMonthOf,
  groupByOwnership,
  ownershipOf,
  returnPctOf,
  summaryOf,
  totalsOf,
  valueMonthOf,
} from './accounts-view.ts';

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

describe('groupByOwnership', () => {
  const acc = (name: string, owner: string | null) => ({ name, owner });
  it('puts yours first, then the household, then each other person; never an empty group', () => {
    const groups = groupByOwnership(
      [acc('x', 'Bob'), acc('a', null), acc('b', 'alice'), acc('y', 'bob'), acc('c', 'carol')],
      'Alice',
    );
    expect(groups.map((g) => g.key)).toEqual(['yours', 'household', 'other:bob', 'other:carol']);
    expect(groups[2].items.map((i) => i.name)).toEqual(['x', 'y']);
  });
  it('omits the household group when there is none', () => {
    const groups = groupByOwnership([acc('b', 'alice')], 'alice');
    expect(groups.map((g) => g.key)).toEqual(['yours']);
    expect(groupByOwnership([], 'alice')).toEqual([]);
  });
});

describe('investment summaries', () => {
  const inst = (added: number, value: number) => ({
    ...instrument(1, null),
    allocatedCents: added,
    currentValueCents: value,
  });
  it('adds what was put in and works out the return', () => {
    const a = { ...account([inst(800, 912), inst(200, 188)]), currentValueCents: 1100 };
    expect(addedOf(a)).toBe(1000);
    expect(summaryOf([a, { ...a, id: 2 }])).toEqual({
      addedCents: 2000,
      valueCents: 2200,
      returnPct: 10,
    });
  });
  it('has no return without money added, and shows a loss as negative', () => {
    expect(returnPctOf(0, 500)).toBeNull();
    expect(returnPctOf(12000, 11640)).toBe(-3);
    expect(returnPctOf(800, 912)).toBe(14);
  });
});
