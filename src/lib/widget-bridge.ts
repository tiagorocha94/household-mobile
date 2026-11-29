import { registerPlugin } from '@capacitor/core';
import type { AccentChoice } from './accent.ts';
import type { Locale } from './i18n/index.ts';
import type { ThemeChoice } from './theme.ts';

interface WidgetAppearance {
  accent: AccentChoice;
  language: Locale;
  expenseLabel: string;
  incomeLabel: string;
  theme: ThemeChoice;
}

interface WidgetTotals {
  /** The month the amounts are for, as `YYYY-MM`. */
  month: string;
  balance: string;
  /** Colours the balance: green, red, or the plain text colour. */
  balanceSign: 'positive' | 'negative' | 'none';
  balanceLabel: string;
  expense: string;
  expenseActionDescription: string;
  expenseLabel: string;
  income: string;
  incomeActionDescription: string;
  incomeLabel: string;
  /** The line under the balance, comparing the spending with the month before; may be empty. */
  comparison: string;
  /** True while amounts are hidden: the widget then offers a tap to show the `…Real` ones. */
  hidden: boolean;
  expenseReal: string;
  incomeReal: string;
  balanceReal: string;
  balanceSignReal: 'positive' | 'negative' | 'none';
  comparisonReal: string;
}

interface CashflowWidgetPlugin {
  /** The goals the widgets show, as the JSON of `WidgetGoals` (see `widget-goals.ts`). */
  setGoals(goals: { payload: string }): Promise<void>;
  setAppearance(appearance: WidgetAppearance): Promise<void>;
  setTotals(totals: WidgetTotals): Promise<void>;
  /** What the "In my account" widget shows, as the JSON of `WidgetAccount` (see `widget-account.ts`). */
  setAccount(account: { payload: string }): Promise<void>;
}

export const CashflowWidget = registerPlugin<CashflowWidgetPlugin>('CashflowWidget');
