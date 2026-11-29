// The household's budget by group for one month, as read from the server, and the figures the
// Budget page draws from it. Nothing here comes from this phone's own movements.

export interface BudgetCategory {
  name: string;
  totalCents: number;
}

export interface BudgetGroup {
  name: string;
  /** The group's share of the month's income, a whole percent. */
  percent: number;
  /** The share of the income in cents; 0 for a month without income. */
  budgetCents: number;
  spentCents: number;
  /** Budget minus spent; negative when over. */
  leftCents: number;
  /** The group's expense categories with spending, the largest first. */
  categories: BudgetCategory[];
}

export interface Budget {
  month: string;
  incomeCents: number;
  expenseCents: number;
  /** Income minus expenses. */
  netCents: number;
  /** Empty when the server has no budget groups. */
  groups: BudgetGroup[];
  /** The months that have movements, newest first. */
  months: string[];
}

/** The colours groups get, by position, as CSS variables (see app.css). Grey is only leftover. */
const GROUP_COLOR_COUNT = 6;

/** The colour of the group at `index`; the palette repeats after six groups. */
export function groupColor(index: number): string {
  return `var(--group-${(index % GROUP_COLOR_COUNT) + 1})`;
}

/** The colour of the leftover slice and its legend dot. */
const LEFTOVER_COLOR = 'var(--leftover)';

/** A row of the Spent tab: a group, or the leftover / over-income line. */
interface SpentRow {
  kind: 'group' | 'leftover' | 'over';
  name: string;
  color: string;
  cents: number;
  /** A whole percent of the base (the income, or the spending when there is none). */
  percent: number;
  categories: BudgetCategory[];
}

export interface SpentView {
  /** What the percentages are of: the income, or what was spent when there is no income. */
  base: 'income' | 'spending';
  /** The slices of the ring: each group that spent, then the leftover when there is one. */
  slices: { category: string; color: string; fraction: number }[];
  rows: SpentRow[];
  /** Income minus expenses when positive, else 0. */
  leftoverCents: number;
  /** Expenses minus income when income exists and is lower than the expenses, else 0. */
  overCents: number;
  /** True when nothing was earned or spent. */
  empty: boolean;
}

const percentOf = (part: number, whole: number) =>
  whole > 0 ? Math.round((part * 100) / whole) : 0;

/**
 * The Spent tab. With income, the ring is the income: each group's spending and the leftover in
 * grey. When spending is higher than the income the ring is the spending, with no grey, and an
 * "over income" row. Without income the ring is the spending and the percentages are of it.
 */
export function spentView(budget: Budget): SpentView {
  const income = budget.incomeCents;
  const spent = budget.groups.reduce((sum, g) => sum + g.spentCents, 0);
  const leftoverCents = income > spent ? income - spent : 0;
  const overCents = income > 0 && spent > income ? spent - income : 0;
  const base: SpentView['base'] = income > 0 ? 'income' : 'spending';
  const baseCents = income > 0 ? income : spent;
  // The ring is the income unless the spending is larger (or there is no income).
  const ringCents = income > spent ? income : spent;

  const rows: SpentRow[] = budget.groups.map((g, i) => ({
    kind: 'group',
    name: g.name,
    color: groupColor(i),
    cents: g.spentCents,
    percent: percentOf(g.spentCents, baseCents),
    categories: g.categories,
  }));
  if (leftoverCents > 0) {
    rows.push({
      kind: 'leftover',
      name: '',
      color: LEFTOVER_COLOR,
      cents: leftoverCents,
      percent: percentOf(leftoverCents, baseCents),
      categories: [],
    });
  } else if (overCents > 0) {
    rows.push({
      kind: 'over',
      name: '',
      color: 'var(--out)',
      cents: overCents,
      percent: percentOf(overCents, baseCents),
      categories: [],
    });
  }

  const slices =
    ringCents > 0
      ? [
          ...budget.groups
            .map((g, i) => ({
              category: g.name,
              color: groupColor(i),
              fraction: g.spentCents / ringCents,
            }))
            .filter((s) => s.fraction > 0),
          ...(leftoverCents > 0
            ? [{ category: '', color: LEFTOVER_COLOR, fraction: leftoverCents / ringCents }]
            : []),
        ]
      : [];

  return {
    base,
    slices,
    rows,
    leftoverCents,
    overCents,
    empty: income === 0 && spent === 0,
  };
}

/** A row of the Plan vs actual tab. */
export interface PlanRow {
  name: string;
  color: string;
  percent: number;
  budgetCents: number;
  spentCents: number;
  leftCents: number;
  /** Spending as a whole percent of the plan; 0 when the plan is 0. */
  spentPercent: number;
  /** How much of the bar is filled, 0 to 1. */
  fill: number;
  over: boolean;
  /** True when the group spent exactly its plan. */
  onPlan: boolean;
}

/** The Plan vs actual tab, or null when there is no plan (no income). */
export function planView(budget: Budget): PlanRow[] | null {
  if (budget.incomeCents <= 0) return null;
  return budget.groups.map((g, i) => ({
    name: g.name,
    color: groupColor(i),
    percent: g.percent,
    budgetCents: g.budgetCents,
    spentCents: g.spentCents,
    leftCents: g.leftCents,
    spentPercent: percentOf(g.spentCents, g.budgetCents),
    fill: g.budgetCents > 0 ? Math.min(1, g.spentCents / g.budgetCents) : g.spentCents > 0 ? 1 : 0,
    over: g.leftCents < 0,
    onPlan: g.leftCents === 0,
  }));
}
