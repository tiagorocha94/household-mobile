// The household's goals as the server describes them, and what the Goals screens work out from
// that: totals, who is ahead of or behind the plan, one goal over time and shortfalls.
// Pure functions; reading from the server and drawing are elsewhere.
import { addMonths, compare } from './date.ts';

/** An account of the household (names such as "Household" come from the server). */
export interface GoalAccount {
  id: number;
  name: string;
  monthlyDepositCents: number;
}

/** What an account holds. `unallocatedCents` is the money not yet given to a goal. */
export interface AccountBalance {
  depositsCents: number;
  allocatedCents: number;
  expensesCents: number;
  /** Leftovers of completed goals that went back to the free money. */
  releasedCents: number;
  /** What the free money paid for goals that spent more than they had. */
  coveredCents: number;
  balanceCents: number;
  unallocatedCents: number;
}

export type GoalStatus = 'active' | 'completed' | 'cancelled';

export interface Goal {
  id: number;
  accountId: number;
  name: string;
  targetCents: number;
  startMonth: string;
  endMonth: string;
  status: GoalStatus;
  totalMonths: number;
  /** Months of the schedule that have begun, counting the current one. */
  elapsedMonths: number;
  monthlyAllocationCents: number;
  allocatedCents: number;
  expensesCents: number;
  /** What is in the goal now: below zero when it has spent more than it had. */
  balanceCents: number;
  /** What the goal held when it was completed; null while it is open. */
  closingBalanceCents: number | null;
  progressPct: number;
}

type GoalMovementType = 'deposit' | 'allocation' | 'expense' | 'release' | 'cover';

/** One money event of a goal; only used to draw the goal over time. */
export interface GoalMovement {
  type: GoalMovementType;
  amountCents: number;
  /** `YYYY-MM`. */
  month: string;
  /** True for money into the goal: an allocation, or the cover of an overspend on closing. */
  goalInflow: boolean;
}

export interface ProjectionMonth {
  month: string;
  depositsCents: number;
  allocationsCents: number;
  expensesCents: number;
  releasedCents: number;
  coveredCents: number;
  /** Money in the accounts at the end of the month. */
  balanceCents: number;
  /** What is free to give to a goal at the end of the month; below zero is a shortfall. */
  unallocatedCents: number;
  isProjection: boolean;
}

/** An account with what the server says about it. */
export interface AccountData {
  account: GoalAccount;
  balance: AccountBalance;
  goals: Goal[];
  /** The projection months; absent when they were not read. */
  projection?: ProjectionMonth[];
  /** The movements of the goals under way, by goal id, for their graphs. */
  movements?: Record<number, GoalMovement[]>;
}

/** The goals, grouped as the overview lists them. Cancelled goals are left out. */
export interface GroupedGoals {
  /** Under way, soonest end first. */
  active: Goal[];
  /** Not started, soonest start first. */
  planned: Goal[];
  completed: Goal[];
}

export function groupGoals(goals: readonly Goal[], currentMonth: string): GroupedGoals {
  const byEnd = (a: Goal, b: Goal) =>
    compare(a.endMonth, b.endMonth) || a.name.localeCompare(b.name);
  const byStart = (a: Goal, b: Goal) =>
    compare(a.startMonth, b.startMonth) || a.name.localeCompare(b.name);
  const open = goals.filter((g) => g.status === 'active');
  return {
    active: open.filter((g) => compare(g.startMonth, currentMonth) <= 0).sort(byEnd),
    planned: open.filter((g) => compare(g.startMonth, currentMonth) > 0).sort(byStart),
    completed: goals.filter((g) => g.status === 'completed').sort(byEnd),
  };
}

/** How what has been put aside compares with an even schedule up to the target. */
export interface Pace {
  /** What the even schedule would have put aside by now. */
  expectedCents: number;
  /** Put aside minus expected: positive is ahead, negative is behind. */
  differenceCents: number;
  kind: 'ahead' | 'behind' | 'onPlan';
  /** Where the plan should be, as a whole percent of the target (for the marker on the bar). */
  expectedPct: number;
}

/**
 * Compares what was allocated to the goal with an even split of the target over its months, up
 * to the current one. The server splits in exact cents with the extra cents first; this plain
 * rounding is for showing where the goal stands, not for accounting.
 */
export function paceOf(goal: Goal): Pace {
  const months = Math.max(goal.totalMonths, 1);
  const elapsed = Math.min(Math.max(goal.elapsedMonths, 0), months);
  const expectedCents = Math.round((goal.targetCents * elapsed) / months);
  const differenceCents = goal.allocatedCents - expectedCents;
  return {
    expectedCents,
    differenceCents,
    kind: differenceCents > 0 ? 'ahead' : differenceCents < 0 ? 'behind' : 'onPlan',
    expectedPct: Math.round((elapsed / months) * 100),
  };
}

/** What a goal shows as its balance: the one it closed with once completed, else what it holds. */
export function shownBalance(
  goal: Pick<Goal, 'status' | 'balanceCents' | 'closingBalanceCents'>,
): number {
  return goal.status === 'completed' && goal.closingBalanceCents !== null
    ? goal.closingBalanceCents
    : goal.balanceCents;
}

/** How far an open goal has spent past its target; 0 otherwise. Only a warning, nothing changes. */
export function overspentCents(
  goal: Pick<Goal, 'status' | 'expensesCents' | 'targetCents'>,
): number {
  return goal.status === 'active' ? Math.max(0, goal.expensesCents - goal.targetCents) : 0;
}

/** The numbers at the top of the overview, for every account or one. */
export interface GoalsTotals {
  /** Saved in the goals that are active or planned. */
  savedCents: number;
  /** Their targets added up. */
  targetCents: number;
  /** How many goals that is. */
  goalCount: number;
  /** Whole percent of the target; 0 without a target. */
  percent: number;
  /** Money in the accounts that no goal has yet. */
  freeCents: number;
  /** All the money in the accounts: saved in goals plus free. */
  accountsCents: number;
  /** What the goals under way ask each month. */
  monthlyCents: number;
}

export function goalsTotals(data: readonly AccountData[], currentMonth: string): GoalsTotals {
  let savedCents = 0;
  let targetCents = 0;
  let goalCount = 0;
  let freeCents = 0;
  let accountsCents = 0;
  let monthlyCents = 0;
  for (const { balance, goals } of data) {
    freeCents += balance.unallocatedCents;
    accountsCents += balance.balanceCents;
    const grouped = groupGoals(goals, currentMonth);
    for (const goal of [...grouped.active, ...grouped.planned]) {
      savedCents += goal.balanceCents;
      targetCents += goal.targetCents;
      goalCount += 1;
    }
    for (const goal of grouped.active) monthlyCents += goal.monthlyAllocationCents;
  }
  const percent = targetCents > 0 ? Math.round((savedCents * 100) / targetCents) : 0;
  return { savedCents, targetCents, goalCount, percent, freeCents, accountsCents, monthlyCents };
}

/** One slice of the money in the accounts: a goal's saving, or what is still free. */
export interface MoneySlice {
  /** The goal's name; null for the free money. */
  goal: string | null;
  cents: number;
  /** Whole percent of the total. */
  percent: number;
}

/**
 * Where the accounts' money is: each goal's balance, largest first, then what is free. Goals
 * with nothing in them and a free amount at or below zero are left out.
 */
export function moneySplit(data: readonly AccountData[]): MoneySlice[] {
  const parts: { goal: string | null; cents: number }[] = [];
  for (const { goals } of data) {
    for (const goal of goals)
      if (goal.balanceCents > 0) parts.push({ goal: goal.name, cents: goal.balanceCents });
  }
  parts.sort((a, b) => b.cents - a.cents);
  const free = data.reduce((sum, d) => sum + d.balance.unallocatedCents, 0);
  if (free > 0) parts.push({ goal: null, cents: free });
  const total = parts.reduce((sum, p) => sum + p.cents, 0);
  return parts.map((p) => ({ ...p, percent: total > 0 ? Math.round((p.cents * 100) / total) : 0 }));
}

/** The first month in which the plan needs more money than is expected to be there. */
export interface Shortfall {
  month: string;
  /** How much is missing; positive. */
  cents: number;
}

/** Looks only at months that have not happened yet, because a past dip is history. */
export function firstShortfall(months: readonly ProjectionMonth[]): Shortfall | null {
  const found = months.find((m) => m.isProjection && m.unallocatedCents < 0);
  return found ? { month: found.month, cents: -found.unallocatedCents } : null;
}

/** Adds the projections of several accounts month by month, for the household view. */
export function sumProjections(lists: readonly (readonly ProjectionMonth[])[]): ProjectionMonth[] {
  const byMonth = new Map<string, ProjectionMonth>();
  for (const list of lists) {
    for (const m of list) {
      const sum = byMonth.get(m.month);
      if (!sum) {
        byMonth.set(m.month, { ...m });
        continue;
      }
      sum.depositsCents += m.depositsCents;
      sum.allocationsCents += m.allocationsCents;
      sum.expensesCents += m.expensesCents;
      sum.releasedCents += m.releasedCents;
      sum.coveredCents += m.coveredCents;
      sum.balanceCents += m.balanceCents;
      sum.unallocatedCents += m.unallocatedCents;
      sum.isProjection = sum.isProjection || m.isProjection;
    }
  }
  return [...byMonth.values()].sort((a, b) => compare(a.month, b.month));
}

/** One month of a goal's chart. */
export interface GoalMonth {
  month: string;
  /** Saved at the end of the month; null for a month that has not begun. */
  savedCents: number | null;
  /** What an even schedule would have by the end of the month. */
  planCents: number;
}

/**
 * A goal over its months: what was saved by the end of each month, from its allocations less
 * what was spent from it or returned, plus what covered an overspend, against an even schedule up to the target.
 */
export function goalOverTime(
  goal: Goal,
  movements: readonly GoalMovement[],
  currentMonth: string,
): GoalMonth[] {
  const planned = Math.max(goal.totalMonths, 1);
  // A goal completed after its end month has its closing movement later; the chart runs to it.
  let last = addMonths(goal.startMonth, planned - 1);
  for (const m of movements) {
    if (compare(m.month, last) > 0 && compare(m.month, currentMonth) <= 0) last = m.month;
  }
  const index = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));
  const months = index(last) - index(goal.startMonth) + 1;
  const rows: GoalMonth[] = [];
  let saved = 0;
  for (let i = 0; i < months; i++) {
    const month = addMonths(goal.startMonth, i);
    for (const m of movements) {
      if (m.month !== month || m.type === 'deposit') continue;
      saved += m.goalInflow ? m.amountCents : -m.amountCents;
    }
    rows.push({
      month,
      savedCents: compare(month, currentMonth) > 0 ? null : saved,
      planCents: Math.round((goal.targetCents * Math.min(i + 1, planned)) / planned),
    });
  }
  return rows;
}
