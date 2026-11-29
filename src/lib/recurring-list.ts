// What the Recurring page shows besides the rows.
import type { CategoryRef, Recurring } from './types.ts';

/** Whether it has ended: its next date is after its end date, so nothing more will come. */
export function isEnded(rule: Pick<Recurring, 'endDate' | 'nextDue'>): boolean {
  return rule.endDate !== null && rule.nextDue > rule.endDate;
}

export interface MonthlyTotals {
  incomeCents: number;
  expenseCents: number;
}

/**
 * What the monthly recurring movements come to every month. Yearly ones are
 * left out (a twelfth of them would not be a real amount), and so are paused
 * and ended ones; a category that is
 * not in the list counts as an expense.
 */
export function monthlyTotals(
  rules: readonly Recurring[],
  categories: readonly CategoryRef[],
): MonthlyTotals {
  const totals = { incomeCents: 0, expenseCents: 0 };
  for (const r of rules) {
    if (r.frequency !== 'monthly' || !r.active || isEnded(r) || r.amountCents === null) continue;
    const income = categories.find((c) => c.name === r.category)?.direction === 'income';
    if (income) totals.incomeCents += r.amountCents;
    else totals.expenseCents += r.amountCents;
  }
  return totals;
}
