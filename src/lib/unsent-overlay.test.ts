import { describe, expect, it } from 'vitest';
import type { AccountsSnapshot } from './accounts.ts';
import type { Budget } from './budget.ts';
import type { AccountData } from './goals.ts';
import { overlayAccounts, overlayBudget, overlayGoals, type Unsent } from './unsent-overlay.ts';

const mv = (over: Partial<Unsent>): Unsent => ({
  date: '2026-12-01',
  category: 'Savings',
  amountCents: 10000,
  note: null,
  ...over,
});

const snapshot = (): AccountsSnapshot => ({
  readAt: '2026-12-01T10:00:00Z',
  savings: [
    {
      id: 1,
      name: 'Rainy',
      owner: null,
      targetCents: 100000,
      progressPct: 50,
      balanceCents: 50000,
      lastSnapshotMonth: '2026-11',
    },
  ],
  goals: [],
  investments: [
    {
      id: 2,
      name: 'Broker',
      owner: null,
      currentValueCents: 30000,
      instruments: [
        {
          id: 21,
          name: 'ETF',
          type: 'etf',
          allocatedCents: 20000,
          currentValueCents: 21000,
          lastSnapshotMonth: '2026-11',
        },
        {
          id: 22,
          name: 'Bonds',
          type: 'fund',
          allocatedCents: 8000,
          currentValueCents: 9000,
          lastSnapshotMonth: null,
        },
      ],
    },
  ],
  credits: [
    {
      id: 3,
      name: 'Loan',
      status: 'active',
      expectedDay: 5,
      outstandingPrincipalCents: 90000,
      progressPct: 10,
      lastPaymentMonth: '2026-11',
      totalPaidCents: null,
    },
  ],
  due: [
    { id: 3, name: 'Loan', month: '2026-12', expectedDay: 5, principalCents: 0, interestCents: 0 },
  ],
  insurance: [],
});

describe('overlayAccounts', () => {
  it('adds a savings deposit, or takes the value given', () => {
    const deposit = mv({ detail: { kind: 'savings', accountId: 1, valueCents: null } });
    const a = overlayAccounts(snapshot(), [deposit], '2026-12');
    expect(a.snapshot.savings[0].balanceCents).toBe(60000);
    expect(a.snapshot.savings[0].progressPct).toBe(60);
    expect(a.counts.savings).toBe(1);

    const valued = mv({ detail: { kind: 'savings', accountId: 1, valueCents: 70000 } });
    expect(overlayAccounts(snapshot(), [valued], '2026-12').snapshot.savings[0]).toMatchObject({
      balanceCents: 70000,
      lastSnapshotMonth: '2026-12',
    });
  });

  it('adds to each instrument and to the account', () => {
    const m = mv({
      category: 'Investments',
      amountCents: 5000,
      detail: {
        kind: 'investments',
        accountId: 2,
        lines: [
          { instrumentId: 21, amountCents: 3000, valueCents: null },
          { instrumentId: 22, amountCents: 2000, valueCents: 12000 },
        ],
      },
    });
    const a = overlayAccounts(snapshot(), [m], '2026-12').snapshot.investments[0];
    expect(a.instruments[0]).toMatchObject({ allocatedCents: 23000, currentValueCents: 24000 });
    expect(a.instruments[1]).toMatchObject({
      allocatedCents: 10000,
      currentValueCents: 12000,
      lastSnapshotMonth: '2026-12',
    });
    expect(a.currentValueCents).toBe(36000);
  });

  it('lowers a credit and clears its due month', () => {
    const m = mv({
      category: 'Credit',
      detail: {
        kind: 'credit',
        creditId: 3,
        principalCents: 8000,
        interestCents: 2000,
        extraordinary: false,
      },
    });
    const a = overlayAccounts(snapshot(), [m], '2026-12');
    expect(a.snapshot.credits[0]).toMatchObject({
      outstandingPrincipalCents: 82000,
      lastPaymentMonth: '2026-12',
    });
    expect(a.snapshot.due).toEqual([]);
    expect(a.counts.credits).toBe(1);
  });

  it('leaves out what it cannot place, and movements of later months', () => {
    const noDetail = mv({});
    const unknown = mv({ detail: { kind: 'savings', accountId: 99, valueCents: null } });
    const later = mv({
      date: '2027-01-02',
      detail: { kind: 'savings', accountId: 1, valueCents: null },
    });
    const a = overlayAccounts(snapshot(), [noDetail, unknown, later], '2026-12');
    expect(a.counts).toEqual({ savings: 0, investments: 0, credits: 0, insurance: 0 });
    expect(a.snapshot.savings[0].balanceCents).toBe(50000);
  });

  it('does not change the snapshot it was given', () => {
    const s = snapshot();
    overlayAccounts(
      s,
      [mv({ detail: { kind: 'savings', accountId: 1, valueCents: null } })],
      '2026-12',
    );
    expect(s.savings[0].balanceCents).toBe(50000);
  });
});

describe('overlayGoals', () => {
  it('adds a deposit to the goal account', () => {
    const account = {
      account: { id: 7, name: 'Holiday', monthlyDepositCents: 0 },
      balance: {
        depositsCents: 100,
        allocatedCents: 0,
        expensesCents: 0,
        releasedCents: 0,
        coveredCents: 0,
        balanceCents: 100,
        unallocatedCents: 100,
      },
      goals: [],
    } satisfies AccountData;
    const m = mv({ category: 'Objectives', detail: { kind: 'goals', accountId: 7 } });
    const r = overlayGoals({ readAt: 'x', accounts: [account] }, [m], '2026-12');
    expect(r.count).toBe(1);
    expect(r.value.accounts[0].balance).toMatchObject({
      depositsCents: 10100,
      balanceCents: 10100,
      unallocatedCents: 10100,
    });
    expect(account.balance.balanceCents).toBe(100);
  });
});

describe('overlayBudget', () => {
  const budget = (): Budget => ({
    month: '2026-12',
    incomeCents: 200000,
    expenseCents: 50000,
    netCents: 150000,
    months: ['2026-12'],
    groups: [
      {
        name: 'Needs',
        percent: 50,
        budgetCents: 100000,
        spentCents: 50000,
        leftCents: 50000,
        categories: [{ name: 'Groceries', totalCents: 50000 }],
      },
    ],
  });
  it('adds an expense of the shown month to its group', () => {
    const r = overlayBudget(budget(), [mv({ category: 'Groceries', amountCents: 2500 })]);
    expect(r.count).toBe(1);
    expect(r.value).toMatchObject({ expenseCents: 52500, netCents: 147500 });
    expect(r.value.groups[0]).toMatchObject({ spentCents: 52500, leftCents: 47500 });
    expect(r.value.groups[0].categories[0].totalCents).toBe(52500);
  });
  it('adds an income and moves each share with it', () => {
    const r = overlayBudget(budget(), [mv({ category: 'Salary', amountCents: 100000 })]);
    expect(r.value.incomeCents).toBe(300000);
    expect(r.value.groups[0]).toMatchObject({ budgetCents: 150000, leftCents: 100000 });
  });
  it('ignores other months', () => {
    const r = overlayBudget(budget(), [mv({ category: 'Groceries', date: '2026-11-30' })]);
    expect(r.count).toBe(0);
  });
});
