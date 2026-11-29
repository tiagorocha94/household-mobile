import { describe, expect, it } from 'vitest';
import {
  firstShortfall,
  goalOverTime,
  goalsTotals,
  groupGoals,
  moneySplit,
  overspentCents,
  paceOf,
  shownBalance,
  sumProjections,
  type AccountData,
  type Goal,
  type ProjectionMonth,
} from './goals.ts';

let nextId = 1;
function goal(over: Partial<Goal> = {}): Goal {
  return {
    id: nextId++,
    accountId: 1,
    name: 'Goal',
    targetCents: 120000,
    startMonth: '2026-01',
    endMonth: '2026-12',
    status: 'active',
    totalMonths: 12,
    elapsedMonths: 6,
    monthlyAllocationCents: 10000,
    allocatedCents: 60000,
    expensesCents: 0,
    balanceCents: 60000,
    closingBalanceCents: null,
    progressPct: 50,
    ...over,
  };
}

const balance = (balanceCents: number, unallocatedCents: number) => ({
  depositsCents: 0,
  allocatedCents: 0,
  expensesCents: 0,
  releasedCents: 0,
  coveredCents: 0,
  balanceCents,
  unallocatedCents,
});

function account(goals: Goal[], balanceCents: number, unallocatedCents: number): AccountData {
  return {
    account: { id: 1, name: 'Household', monthlyDepositCents: 100000 },
    balance: balance(balanceCents, unallocatedCents),
    goals,
  };
}

describe('groupGoals', () => {
  it('separates the goals under way, the planned ones and the completed ones', () => {
    const goals = [
      goal({ name: 'B', endMonth: '2026-12' }),
      goal({ name: 'A', endMonth: '2026-08' }),
      goal({ name: 'Later', startMonth: '2027-01', endMonth: '2027-06' }),
      goal({ name: 'Done', status: 'completed' }),
      goal({ name: 'Dropped', status: 'cancelled' }),
    ];
    const grouped = groupGoals(goals, '2026-11');
    expect(grouped.active.map((g) => g.name)).toEqual(['A', 'B']);
    expect(grouped.planned.map((g) => g.name)).toEqual(['Later']);
    expect(grouped.completed.map((g) => g.name)).toEqual(['Done']);
  });

  it('counts a goal that starts this month as under way', () => {
    const grouped = groupGoals([goal({ startMonth: '2026-11' })], '2026-11');
    expect(grouped.active).toHaveLength(1);
  });
});

describe('paceOf', () => {
  it('is behind when less than the even schedule was put aside', () => {
    const pace = paceOf(goal({ elapsedMonths: 9, allocatedCents: 80000 }));
    expect(pace).toMatchObject({
      expectedCents: 90000,
      differenceCents: -10000,
      kind: 'behind',
      expectedPct: 75,
    });
  });

  it('is ahead when more was put aside, and on plan when equal', () => {
    expect(paceOf(goal({ allocatedCents: 70000 })).kind).toBe('ahead');
    expect(paceOf(goal({ allocatedCents: 60000 })).kind).toBe('onPlan');
  });

  it('expects nothing before the goal starts and everything after it ends', () => {
    expect(paceOf(goal({ elapsedMonths: 0, allocatedCents: 0 })).expectedCents).toBe(0);
    expect(paceOf(goal({ elapsedMonths: 15, allocatedCents: 120000 })).expectedCents).toBe(120000);
  });

  it('does not divide by zero', () => {
    expect(paceOf(goal({ totalMonths: 0, elapsedMonths: 0, targetCents: 0 })).expectedCents).toBe(
      0,
    );
  });
});

describe('goalsTotals', () => {
  it('adds up the goals under way and planned, the free money and the monthly need', () => {
    const data = [
      account(
        [
          goal({ balanceCents: 250000, targetCents: 600000, monthlyAllocationCents: 50000 }),
          goal({ balanceCents: 180000, targetCents: 240000, monthlyAllocationCents: 20000 }),
          goal({
            startMonth: '2027-01',
            balanceCents: 0,
            targetCents: 60000,
            monthlyAllocationCents: 10000,
          }),
          goal({ status: 'completed', balanceCents: 0, targetCents: 99999 }),
        ],
        575000,
        65000,
      ),
    ];
    expect(goalsTotals(data, '2026-11')).toEqual({
      savedCents: 430000,
      targetCents: 900000,
      goalCount: 3,
      percent: 48,
      freeCents: 65000,
      accountsCents: 575000,
      monthlyCents: 70000,
    });
  });

  it('adds up several accounts', () => {
    const data = [
      account([goal({ balanceCents: 100 })], 500, 400),
      account([goal({ balanceCents: 200 })], 300, 100),
    ];
    const totals = goalsTotals(data, '2026-11');
    expect(totals.savedCents).toBe(300);
    expect(totals.freeCents).toBe(500);
    expect(totals.accountsCents).toBe(800);
  });

  it('has no percent without a target', () => {
    expect(goalsTotals([account([], 0, 0)], '2026-11').percent).toBe(0);
  });
});

describe('moneySplit', () => {
  it('lists the goals largest first, then the free money, adding up to 100 %', () => {
    const data = [
      account(
        [
          goal({ name: 'Small', balanceCents: 100 }),
          goal({ name: 'Big', balanceCents: 300 }),
          goal({ name: 'Empty', balanceCents: 0 }),
        ],
        600,
        200,
      ),
    ];
    expect(moneySplit(data)).toEqual([
      { goal: 'Big', cents: 300, percent: 50 },
      { goal: 'Small', cents: 100, percent: 17 },
      { goal: null, cents: 200, percent: 33 },
    ]);
  });

  it('leaves out free money that is not positive', () => {
    const data = [account([goal({ name: 'A', balanceCents: 100 })], 0, -100)];
    expect(moneySplit(data).map((s) => s.goal)).toEqual(['A']);
  });
});

function month(
  m: string,
  unallocatedCents: number,
  isProjection: boolean,
  balanceCents = 0,
): ProjectionMonth {
  return {
    month: m,
    depositsCents: 100,
    allocationsCents: 10,
    expensesCents: 1,
    releasedCents: 0,
    coveredCents: 0,
    balanceCents,
    unallocatedCents,
    isProjection,
  };
}

describe('firstShortfall', () => {
  it('finds the first future month that goes below zero', () => {
    const months = [
      month('2026-07', -50, false),
      month('2026-12', 10, true),
      month('2027-03', -120, true),
    ];
    expect(firstShortfall(months)).toEqual({ month: '2027-03', cents: 120 });
  });

  it('ignores a dip in the past and has none when all is fine', () => {
    expect(firstShortfall([month('2026-07', -50, false), month('2026-12', 10, true)])).toBeNull();
  });
});

describe('sumProjections', () => {
  it('adds the accounts month by month, in order', () => {
    const a = [month('2026-12', 100, true, 1000), month('2026-11', 50, false, 900)];
    const b = [month('2026-11', -20, false, 100)];
    const sum = sumProjections([a, b]);
    expect(sum.map((m) => m.month)).toEqual(['2026-11', '2026-12']);
    expect(sum[0]).toMatchObject({ unallocatedCents: 30, balanceCents: 1000, depositsCents: 200 });
    expect(sum[1].balanceCents).toBe(1000);
  });
});

describe('goalOverTime', () => {
  const g = goal({ startMonth: '2026-03', endMonth: '2026-06', totalMonths: 4, targetCents: 4000 });
  const alloc = (m: string, cents: number) => ({
    type: 'allocation' as const,
    amountCents: cents,
    month: m,
    goalInflow: true,
  });

  it('adds up the saving to the end of each month, and nothing after the current month', () => {
    const rows = goalOverTime(
      g,
      [
        alloc('2026-03', 1000),
        alloc('2026-04', 1000),
        { type: 'expense', amountCents: 300, month: '2026-04', goalInflow: false },
      ],
      '2026-04',
    );
    expect(rows.map((r) => r.savedCents)).toEqual([1000, 1700, null, null]);
    expect(rows.map((r) => r.planCents)).toEqual([1000, 2000, 3000, 4000]);
    expect(rows.map((r) => r.month)).toEqual(['2026-03', '2026-04', '2026-05', '2026-06']);
  });

  it('keeps the same total through a month with nothing recorded', () => {
    const rows = goalOverTime(g, [alloc('2026-03', 1000)], '2026-05');
    expect(rows.map((r) => r.savedCents)).toEqual([1000, 1000, 1000, null]);
  });

  it('ignores deposits, which belong to the account and not to a goal', () => {
    const rows = goalOverTime(
      g,
      [{ type: 'deposit', amountCents: 9999, month: '2026-03', goalInflow: false }],
      '2026-03',
    );
    expect(rows[0].savedCents).toBe(0);
  });
});

describe('shownBalance', () => {
  it('is the closing balance once completed and the balance while open', () => {
    expect(
      shownBalance(goal({ status: 'completed', balanceCents: 0, closingBalanceCents: -350 })),
    ).toBe(-350);
    expect(
      shownBalance(goal({ status: 'active', balanceCents: 900, closingBalanceCents: null })),
    ).toBe(900);
  });
});

describe('overspentCents', () => {
  it('is how far an open goal spent past its target', () => {
    expect(overspentCents(goal({ targetCents: 1000, expensesCents: 1350 }))).toBe(350);
    expect(overspentCents(goal({ targetCents: 1000, expensesCents: 1000 }))).toBe(0);
  });
  it('is zero for a goal that is not open', () => {
    expect(
      overspentCents(goal({ status: 'completed', targetCents: 1000, expensesCents: 1350 })),
    ).toBe(0);
  });
});

describe('goalOverTime for a goal closed after its end month', () => {
  it('runs on to the closing month, holding the plan at the target', () => {
    const rows = goalOverTime(
      goal({ startMonth: '2026-01', totalMonths: 2, targetCents: 2000, status: 'completed' }),
      [
        { type: 'allocation', amountCents: 2000, month: '2026-01', goalInflow: true },
        { type: 'release', amountCents: 2000, month: '2026-04', goalInflow: false },
      ],
      '2026-06',
    );
    expect(rows.map((r) => r.month)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04']);
    expect(rows.map((r) => r.savedCents)).toEqual([2000, 2000, 2000, 0]);
    expect(rows.map((r) => r.planCents)).toEqual([1000, 2000, 2000, 2000]);
  });
});

describe('goalOverTime with a closing movement', () => {
  it('brings an overspent goal back to zero with the cover', () => {
    const rows = goalOverTime(
      goal({ startMonth: '2026-01', totalMonths: 3, targetCents: 3000, status: 'completed' }),
      [
        { type: 'allocation', amountCents: 3000, month: '2026-01', goalInflow: true },
        { type: 'expense', amountCents: 3500, month: '2026-02', goalInflow: false },
        { type: 'cover', amountCents: 500, month: '2026-03', goalInflow: true },
      ],
      '2026-03',
    );
    expect(rows.map((r) => r.savedCents)).toEqual([3000, -500, 0]);
  });
});
