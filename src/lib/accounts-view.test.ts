import { describe, expect, it } from 'vitest';
import type { AccountsSnapshot, Credit, InsurancePolicy, InvestmentAccount } from './accounts.ts';
import { POLICY_KINDS } from './accounts.ts';
import {
  addedOf,
  dueMonthOf,
  groupByOwnership,
  ownershipOf,
  POLICY_KIND_LABELS,
  policyGroups,
  realCostOf,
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
  totalPaidCents: null,
});
const policy = (id: number, name: string, status: string, paid: number): InsurancePolicy => ({
  id,
  name,
  kind: 'car',
  insurer: 'Insurer',
  startMonth: '2026-01',
  endMonth: status === 'ended' ? '2026-06' : null,
  credit: null,
  status,
  totalPaidCents: paid,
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
    insurance: [policy(1, 'Car cover', 'active', 3800), policy(2, 'Old home', 'ended', 1200)],
  };

  it('adds up what is saved, invested, still to pay (not counting paid off credits) and paid on insurance', () => {
    expect(totalsOf(snapshot)).toEqual({
      savingsCents: 500,
      investmentsCents: 1200,
      creditsCents: 10000,
      insuranceCents: 5000,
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

describe('policyGroups', () => {
  it('splits the policies into active and ended, each by name', () => {
    const { active, ended } = policyGroups([
      policy(1, 'Mortgage life', 'active', 0),
      policy(2, 'Old home', 'ended', 0),
      policy(3, 'Car cover', 'active', 0),
    ]);
    expect(active.map((p) => p.id)).toEqual([3, 1]);
    expect(ended.map((p) => p.id)).toEqual([2]);
  });

  it('has a text for every kind', () => {
    expect(Object.keys(POLICY_KIND_LABELS).sort()).toEqual([...POLICY_KINDS].sort());
  });
});

describe('realCostOf', () => {
  const car = { ...credit(1, 'active', 1000), name: 'Car loan', totalPaidCents: 100000 };
  const cover = (name: string, credit: string | null, paid: number) => ({
    ...policy(1, name, 'active', paid),
    credit,
  });

  it('adds every premium of the policies naming the credit, ended ones too', () => {
    const ended = { ...cover('Old', 'Car loan', 1200), status: 'ended' };
    expect(
      realCostOf(car, [cover('Car cover', 'Car loan', 3800), ended, cover('Health', null, 9900)]),
    ).toEqual({ insuranceCents: 5000, totalCents: 105000 });
  });

  it('says nothing when no policy names the credit or the paid total is not known', () => {
    expect(
      realCostOf(car, [cover('Health', null, 9900), cover('Home', 'Mortgage', 100)]),
    ).toBeNull();
    expect(
      realCostOf({ ...car, totalPaidCents: null }, [cover('Car cover', 'Car loan', 3800)]),
    ).toBeNull();
  });
});
