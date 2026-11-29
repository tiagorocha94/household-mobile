// Turns what the server answers about goals into the types of goals.ts. The answers come over
// the network, so every field is checked; anything that does not look right makes the whole
// answer null instead of putting wrong numbers on a screen.
import type {
  AccountBalance,
  AccountData,
  Goal,
  GoalAccount,
  GoalMovement,
  GoalStatus,
  ProjectionMonth,
} from './goals.ts';

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const text = (v: unknown): v is string => typeof v === 'string';
const month = (v: unknown): v is string => text(v) && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/** Maps each item with `one`; null when the value is not an array or any item is bad. */
function many<T>(v: unknown, one: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(v)) return null;
  const out: T[] = [];
  for (const item of v) {
    const parsed = one(item);
    if (parsed === null) return null;
    out.push(parsed);
  }
  return out;
}

function parseAccount(v: unknown): GoalAccount | null {
  if (!isObj(v) || !int(v.id) || !text(v.name) || !int(v.monthlyDepositCents)) return null;
  return { id: v.id, name: v.name, monthlyDepositCents: v.monthlyDepositCents };
}

export function parseAccounts(v: unknown): GoalAccount[] | null {
  return many(v, parseAccount);
}

/** The answer of `GET /goals/accounts/{id}`: the account and its balance. */
export function parseAccountDetail(
  v: unknown,
): { account: GoalAccount; balance: AccountBalance } | null {
  if (!isObj(v)) return null;
  const account = parseAccount(v.account);
  const b = v.balance;
  if (
    !account ||
    !isObj(b) ||
    !int(b.depositsCents) ||
    !int(b.allocatedCents) ||
    !int(b.expensesCents) ||
    !int(b.releasedCents) ||
    !int(b.coveredCents) ||
    !int(b.balanceCents) ||
    !int(b.unallocatedCents)
  ) {
    return null;
  }
  return {
    account,
    balance: {
      depositsCents: b.depositsCents,
      allocatedCents: b.allocatedCents,
      expensesCents: b.expensesCents,
      releasedCents: b.releasedCents,
      coveredCents: b.coveredCents,
      balanceCents: b.balanceCents,
      unallocatedCents: b.unallocatedCents,
    },
  };
}

const STATUSES: readonly GoalStatus[] = ['active', 'completed', 'cancelled'];

function parseGoal(v: unknown): Goal | null {
  if (
    !isObj(v) ||
    !int(v.id) ||
    !int(v.accountId) ||
    !text(v.name) ||
    !int(v.targetCents) ||
    !month(v.startMonth) ||
    !month(v.endMonth) ||
    !text(v.status) ||
    !STATUSES.includes(v.status as GoalStatus) ||
    !int(v.totalMonths) ||
    !int(v.elapsedMonths) ||
    !int(v.monthlyAllocationCents) ||
    !int(v.allocatedCents) ||
    !int(v.expensesCents) ||
    !int(v.balanceCents) ||
    !(v.closingBalanceCents === null || int(v.closingBalanceCents)) ||
    !int(v.progressPct)
  ) {
    return null;
  }
  return {
    id: v.id,
    accountId: v.accountId,
    name: v.name,
    targetCents: v.targetCents,
    startMonth: v.startMonth,
    endMonth: v.endMonth,
    status: v.status as GoalStatus,
    totalMonths: v.totalMonths,
    elapsedMonths: v.elapsedMonths,
    monthlyAllocationCents: v.monthlyAllocationCents,
    allocatedCents: v.allocatedCents,
    expensesCents: v.expensesCents,
    balanceCents: v.balanceCents,
    closingBalanceCents: v.closingBalanceCents,
    progressPct: v.progressPct,
  };
}

export function parseGoals(v: unknown): Goal[] | null {
  return many(v, parseGoal);
}

const MOVEMENT_TYPES = ['deposit', 'allocation', 'expense', 'release', 'cover'] as const;

function parseMovement(v: unknown): GoalMovement | null {
  if (
    !isObj(v) ||
    !text(v.type) ||
    !(MOVEMENT_TYPES as readonly string[]).includes(v.type) ||
    !int(v.amountCents) ||
    !month(v.month) ||
    typeof v.goalInflow !== 'boolean'
  ) {
    return null;
  }
  return {
    type: v.type as GoalMovement['type'],
    amountCents: v.amountCents,
    month: v.month,
    goalInflow: v.goalInflow,
  };
}

/** The answer of `GET /goals/{id}`: the goal and the movements of it. */
export function parseGoalDetail(v: unknown): { goal: Goal; movements: GoalMovement[] } | null {
  if (!isObj(v)) return null;
  const goal = parseGoal(v.goal);
  const movements = many(v.movements, parseMovement);
  return goal && movements ? { goal, movements } : null;
}

function parseProjectionMonth(v: unknown): ProjectionMonth | null {
  if (
    !isObj(v) ||
    !month(v.month) ||
    !int(v.depositsCents) ||
    !int(v.allocationsCents) ||
    !int(v.expensesCents) ||
    !int(v.releasedCents) ||
    !int(v.coveredCents) ||
    !int(v.balanceCents) ||
    !int(v.unallocatedCents) ||
    typeof v.isProjection !== 'boolean'
  ) {
    return null;
  }
  return {
    month: v.month,
    depositsCents: v.depositsCents,
    allocationsCents: v.allocationsCents,
    expensesCents: v.expensesCents,
    releasedCents: v.releasedCents,
    coveredCents: v.coveredCents,
    balanceCents: v.balanceCents,
    unallocatedCents: v.unallocatedCents,
    isProjection: v.isProjection,
  };
}

/** The answer of `GET /goals/accounts/{id}/projection`: its months. */
export function parseProjection(v: unknown): ProjectionMonth[] | null {
  return isObj(v) ? many(v.months, parseProjectionMonth) : null;
}

function parseMovementsById(v: unknown): Record<number, GoalMovement[]> | null {
  if (!isObj(v)) return null;
  const out: Record<number, GoalMovement[]> = {};
  for (const [key, list] of Object.entries(v)) {
    if (!/^\d+$/.test(key)) return null;
    const parsed = many(list, parseMovement);
    if (!parsed) return null;
    out[Number(key)] = parsed;
  }
  return out;
}

/** What is kept on the phone: parsed again on loading, because stored text can be old or damaged. */
export function parseAccountData(v: unknown): AccountData | null {
  if (!isObj(v)) return null;
  const detail = parseAccountDetail({ account: v.account, balance: v.balance });
  const goals = parseGoals(v.goals);
  const projection =
    v.projection === undefined ? undefined : parseProjection({ months: v.projection });
  const movements = v.movements === undefined ? undefined : parseMovementsById(v.movements);
  if (!detail || !goals || projection === null || movements === null) return null;
  return {
    ...detail,
    goals,
    ...(projection ? { projection } : {}),
    ...(movements ? { movements } : {}),
  };
}
