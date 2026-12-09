// The household's categories. Each name must be exactly as in household-webapp's
// cashflow_categories.csv (the import rejects unknown and duplicate names), and
// so must its direction. Icons are Lucide names registered in icons.ts. The list
// is fixed in code: there is no editing in the app. A category's role on the
// server (savings, investments, goals, credits or insurance, in the `role` column of the
// CSV) is set there; the app repeats it in `role` for the categories whose
// expense can say where the money went (movement-detail.ts).
import type { IconName } from './icons.ts';
import type { CategoryRef } from './types.ts';

/** A category as the app shows it. */
export interface Category extends CategoryRef {
  /** A Lucide icon name from the registry in icons.ts. */
  icon: IconName;
  /** A hex colour, readable on the app background. */
  color: string;
  /**
   * Where the money of an expense in this category goes, as in the server's `role` column:
   * savings, investments, goals, credits or insurance. For insurance the detail is the policy the
   * premium paid. For goals the detail is the goal account the money was
   * deposited into (no goal is chosen: allocations follow the schedule on the server).
   */
  role?: 'savings' | 'investments' | 'goals' | 'credits' | 'insurance';
  /** Monthly limit in cents, set per phone (see category-prefs.ts); not in the fixed list. */
  monthlyLimitCents?: number;
  /** Per phone: false hides it from the add form and its limit. Missing means on. */
  enabled?: boolean;
}

/** The categories, in the order they are shown: expenses, then incomes. */
export const CATEGORIES: readonly Category[] = [
  { name: 'Restaurant', direction: 'expense', icon: 'utensils', color: '#E76F51' },
  { name: 'Mortgage', direction: 'expense', icon: 'house', color: '#8D6E63', role: 'credits' },
  {
    name: 'Insurance',
    direction: 'expense',
    icon: 'shield-check',
    color: '#64748B',
    role: 'insurance',
  },
  { name: 'Security', direction: 'expense', icon: 'shield', color: '#475569' },
  { name: 'Water', direction: 'expense', icon: 'droplets', color: '#2196F3' },
  { name: 'Electricity', direction: 'expense', icon: 'zap', color: '#EAB308' },
  { name: 'Groceries', direction: 'expense', icon: 'shopping-basket', color: '#65A30D' },
  { name: 'Health', direction: 'expense', icon: 'heart-pulse', color: '#E11D48' },
  { name: 'Telecom', direction: 'expense', icon: 'smartphone', color: '#6366F1' },
  {
    name: 'Investments',
    direction: 'expense',
    icon: 'trending-up',
    color: '#0D9488',
    role: 'investments',
  },
  { name: 'Objectives', direction: 'expense', icon: 'target', color: '#A855F7', role: 'goals' },
  { name: 'Savings', direction: 'expense', icon: 'piggy-bank', color: '#06B6D4', role: 'savings' },
  { name: 'Leisure', direction: 'expense', icon: 'gamepad-2', color: '#D946EF' },
  { name: 'Bank Fees', direction: 'expense', icon: 'landmark', color: '#78716C' },
  { name: 'Transportation', direction: 'expense', icon: 'car-front', color: '#0284C7' },
  { name: 'Education', direction: 'expense', icon: 'graduation-cap', color: '#7C3AED' },
  { name: 'Gifts', direction: 'expense', icon: 'gift', color: '#EC4899' },
  { name: 'Miscellaneous', direction: 'expense', icon: 'shapes', color: '#9CA3AF' },
  { name: 'Salary', direction: 'income', icon: 'briefcase', color: '#16A34A' },
  { name: 'Interest', direction: 'income', icon: 'percent', color: '#0D9488' },
  { name: 'Bonus', direction: 'income', icon: 'award', color: '#F59E0B' },
  { name: 'Meal Allowance', direction: 'income', icon: 'utensils', color: '#84CC16' },
  { name: 'Gift', direction: 'income', icon: 'gift', color: '#EC4899' },
  { name: 'Others', direction: 'income', icon: 'ellipsis', color: '#9CA3AF' },
];

/** Finds a category by its exact name. */
export function findCategory(name: string): Category | undefined {
  return CATEGORIES.find((c) => c.name === name);
}

/** What is shown for a stored category name the list does not have. */
export const UNKNOWN_CATEGORY = {
  icon: 'circle-question-mark',
  color: '#5D6B78',
} as const satisfies { icon: IconName; color: string };

/**
 * How a stored category name looks: its entry in `categories` (the list with this
 * phone's choices applied), else the built-in one, else the unknown category with
 * that name, so a name that has left the list still shows something.
 */
export function categoryLook(name: string, categories: readonly Category[]): Category {
  return (
    categories.find((c) => c.name === name) ??
    findCategory(name) ?? { ...UNKNOWN_CATEGORY, name, direction: 'expense' }
  );
}
