import { basisShort } from './compare-text.ts';
import type { MonthComparison } from './compare.ts';
import { t } from './i18n/index.ts';
import { formatCents } from './money.ts';
import type { DirectionTotals } from './totals.ts';

/** What the widget colours the balance by: its sign, or nothing when it is hidden or zero. */
type BalanceSign = 'positive' | 'negative' | 'none';

export interface WidgetTotalsText {
  expense: string;
  income: string;
  balance: string;
  balanceSign: BalanceSign;
}

/** Formats the current-month totals for the home-screen widget. */
export function formatWidgetTotals(
  totals: DirectionTotals,
  hideAmounts: boolean,
  hiddenLabel: string,
): WidgetTotalsText {
  if (hideAmounts) {
    return {
      expense: hiddenLabel,
      income: hiddenLabel,
      balance: hiddenLabel,
      balanceSign: 'none',
    };
  }

  const balance = totals.income - totals.expense;
  return {
    expense: formatCents(totals.expense),
    income: formatCents(totals.income),
    balanceSign: balance > 0 ? 'positive' : balance < 0 ? 'negative' : 'none',
    balance: `${balance > 0 ? '+' : balance < 0 ? '−' : ''}${formatCents(Math.abs(balance))}`,
  };
}

/**
 * The line under the balance: how this month's spending compares with the same days of the month
 * before ("€86 less spent than 1–16 Oct"). Empty when amounts are hidden, when there is nothing to
 * compare, or when nothing was spent before (the overview words that as "new").
 */
export function widgetComparison(comparison: MonthComparison | null, hideAmounts: boolean): string {
  if (hideAmounts || comparison === null) return '';
  const { expense } = comparison;
  const what = basisShort(comparison.basis, comparison.previous);
  if (expense.kind === 'same') return t('widget.compareSame', { what });
  if (expense.kind !== 'more' && expense.kind !== 'less') return '';
  const amount = formatCents(Math.abs(expense.cents - expense.previousCents));
  return t(expense.kind === 'less' ? 'widget.compareLess' : 'widget.compareMore', { amount, what });
}
