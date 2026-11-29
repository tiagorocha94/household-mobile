import { describe, expect, it } from 'vitest';
import {
  parseAccountData,
  parseAccountDetail,
  parseAccounts,
  parseGoalDetail,
  parseGoals,
  parseProjection,
} from './goals-parse.ts';

const goal = {
  id: 7,
  accountId: 1,
  name: 'Trip',
  targetCents: 120050,
  startMonth: '2026-01',
  endMonth: '2026-12',
  status: 'active',
  totalMonths: 12,
  elapsedMonths: 10,
  monthlyAllocationCents: 10005,
  allocatedCents: 100050,
  expensesCents: 0,
  balanceCents: 100050,
  closingBalanceCents: null,
  progressPct: 83,
};
const balance = {
  depositsCents: 5,
  allocatedCents: 4,
  expensesCents: 3,
  releasedCents: 2,
  coveredCents: 1,
  balanceCents: 1,
  unallocatedCents: 0,
};
const account = { id: 1, name: 'Household', monthlyDepositCents: 36600 };
const projectionMonth = {
  month: '2026-12',
  depositsCents: 1,
  allocationsCents: 2,
  expensesCents: 3,
  releasedCents: 4,
  coveredCents: 0,
  balanceCents: 5,
  unallocatedCents: -6,
  isProjection: true,
};

describe('parsing what the server says', () => {
  it('reads accounts, an account with its balance, goals and a projection', () => {
    expect(parseAccounts([account])).toEqual([account]);
    expect(parseAccountDetail({ account, balance })).toEqual({ account, balance });
    expect(parseGoals([goal])).toEqual([goal]);
    expect(parseProjection({ monthlyDepositCents: 1, months: [projectionMonth] })).toEqual([
      projectionMonth,
    ]);
  });

  it('reads a goal with its movements and drops the fields it does not use', () => {
    const movement = {
      id: 1,
      accountId: 1,
      goalId: 7,
      goalName: 'Trip',
      type: 'allocation',
      amountCents: 100,
      month: '2026-01',
      description: '',
      createdAt: 'x',
      accountInflow: false,
      goalInflow: true,
    };
    expect(parseGoalDetail({ goal, movements: [movement] })).toEqual({
      goal,
      movements: [{ type: 'allocation', amountCents: 100, month: '2026-01', goalInflow: true }],
    });
  });

  it('refuses the whole answer when anything is not as expected', () => {
    expect(parseAccounts({ id: 1 })).toBeNull();
    expect(parseAccounts([account, { ...account, id: '2' }])).toBeNull();
    expect(parseGoals([{ ...goal, status: 'paused' }])).toBeNull();
    expect(parseGoals([{ ...goal, startMonth: '2026-13' }])).toBeNull();
    expect(parseGoals([{ ...goal, targetCents: 10.5 }])).toBeNull();
    expect(parseAccountDetail({ account, balance: { ...balance, balanceCents: null } })).toBeNull();
    expect(parseProjection({ months: [{ ...projectionMonth, isProjection: 'yes' }] })).toBeNull();
    expect(parseGoalDetail({ goal, movements: [{ type: 'gift' }] })).toBeNull();
    expect(parseGoals(null)).toBeNull();
  });

  it('reads the stored form of an account, with or without its projection', () => {
    const stored = { account, balance, goals: [goal], projection: [projectionMonth] };
    expect(parseAccountData(stored)).toEqual(stored);
    const withoutProjection = parseAccountData({ account, balance, goals: [goal] });
    expect(withoutProjection).toEqual({ account, balance, goals: [goal] });
    expect(
      parseAccountData({ account, balance, goals: [goal], projection: [{ nope: 1 }] }),
    ).toBeNull();
    expect(parseAccountData('text')).toBeNull();
    const movements = {
      7: [{ type: 'allocation', amountCents: 5, month: '2026-01', goalInflow: true }],
    };
    expect(parseAccountData({ account, balance, goals: [goal], movements })).toEqual({
      account,
      balance,
      goals: [goal],
      movements,
    });
    expect(parseAccountData({ account, balance, goals: [goal], movements: { x: [] } })).toBeNull();
  });
});
