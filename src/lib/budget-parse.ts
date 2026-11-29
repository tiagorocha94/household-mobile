// Turns the server's answer about a month's budget into the types of budget.ts. The answer comes
// over the network, so every field is checked; anything that does not look right makes the whole
// answer null instead of putting wrong numbers on a screen.
import type { Budget, BudgetCategory, BudgetGroup } from './budget.ts';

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

function parseCategory(v: unknown): BudgetCategory | null {
  if (!isObj(v) || !text(v.name) || !int(v.totalCents)) return null;
  return { name: v.name, totalCents: v.totalCents };
}

function parseGroup(v: unknown): BudgetGroup | null {
  if (
    !isObj(v) ||
    !text(v.name) ||
    !int(v.percent) ||
    !int(v.budgetCents) ||
    !int(v.spentCents) ||
    !int(v.leftCents)
  ) {
    return null;
  }
  const categories = many(v.categories, parseCategory);
  if (!categories) return null;
  return {
    name: v.name,
    percent: v.percent,
    budgetCents: v.budgetCents,
    spentCents: v.spentCents,
    leftCents: v.leftCents,
    categories,
  };
}

/** The answer of `GET /cashflow/budget/{month}`; null when it is not understood. */
export function parseBudget(v: unknown): Budget | null {
  if (
    !isObj(v) ||
    !month(v.month) ||
    !int(v.incomeCents) ||
    !int(v.expenseCents) ||
    !int(v.netCents)
  ) {
    return null;
  }
  const groups = many(v.byGroup, parseGroup);
  const months = many(v.months, (m) => (month(m) ? m : null));
  if (!groups || !months) return null;
  return {
    month: v.month,
    incomeCents: v.incomeCents,
    expenseCents: v.expenseCents,
    netCents: v.netCents,
    groups,
    months,
  };
}

/** A budget as kept on the phone (the app's own shape, with `groups`); null when not understood. */
export function parseStoredBudget(v: unknown): Budget | null {
  return isObj(v) ? parseBudget({ ...v, byGroup: v.groups }) : null;
}
