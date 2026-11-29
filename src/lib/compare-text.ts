// The words for a comparison with the previous month (see compare.ts).
import { changeTone } from './category-view.ts';
import type { Basis, Delta } from './compare.ts';
import { formatMonth, formatMonthShort } from './date.ts';
import { t } from './i18n/index.ts';
import { formatCents } from './money.ts';
import type { Direction } from './types.ts';

/** How a worded change should look: `better` is green, `worse` red, `flat` plain. */
type Tone = 'better' | 'worse' | 'flat';

export interface Wording {
  text: string;
  tone: Tone;
}

const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '');

/** What the previous month is compared in: "1–7 Oct" while a month runs, "Oct" once it is over. */
export function basisShort(basis: Basis, previous: string): string {
  const month = formatMonthShort(previous);
  return basis.kind === 'sameDays' ? `1–${basis.previousToDay} ${month}` : month;
}

/** The same, with the whole month's name and year when it is a whole month. */
function basisLong(basis: Basis, previous: string): string {
  return basis.kind === 'sameDays' ? basisShort(basis, previous) : formatMonth(previous);
}

/** The change as a figure: "+6 %", or "+46,20 €" when `euros` is asked for. */
function change(delta: Delta, euros: boolean): string {
  if (euros) {
    const diff = delta.cents - delta.previousCents;
    return `${signed(diff)}${formatCents(Math.abs(diff))}`;
  }
  return `${signed(delta.percent ?? 0)}${Math.abs(delta.percent ?? 0)} %`;
}

/**
 * The line under a category: "+12,00 € vs 1–7 Oct", "same as Oct", "new this month".
 * With amounts hidden the percentage replaces the euros. Null when there is nothing to say.
 */
export function categoryWording(
  delta: Delta,
  direction: Direction,
  basis: Basis,
  previous: string,
  hideAmounts: boolean,
): Wording | null {
  const what = basisShort(basis, previous);
  if (delta.kind === 'none') return null;
  if (delta.kind === 'new') return { text: t('compare.new'), tone: 'flat' };
  if (delta.kind === 'same') return { text: t('compare.sameAs', { what }), tone: 'flat' };
  return {
    text: t('compare.vs', { change: change(delta, !hideAmounts), what }),
    tone: changeTone(delta.percent ?? 0, direction),
  };
}

/**
 * A direction's change for the overview: "+46,20 € (+6 %)", or "+6 %" when amounts are hidden,
 * "same" or "new"; null when there is nothing to say.
 */
function summaryPart(delta: Delta, direction: Direction, hideAmounts: boolean): Wording | null {
  if (delta.kind === 'none') return null;
  if (delta.kind === 'new') return { text: t('compare.newShort'), tone: 'flat' };
  if (delta.kind === 'same') return { text: t('compare.same'), tone: 'flat' };
  return {
    text: hideAmounts ? change(delta, false) : `${change(delta, true)} (${change(delta, false)})`,
    tone: changeTone(delta.percent ?? 0, direction),
  };
}

export interface Summary {
  /** What the months are compared in, said once: "vs 1–22 Oct". */
  basis: string;
  parts: { label: string; wording: Wording }[];
}

/** "vs 1–22 Oct" with expenses "+46,20 € (+6 %)" and incomes "same"; null when neither has anything. */
export function summaryWording(
  expense: Delta,
  income: Delta,
  basis: Basis,
  previous: string,
  hideAmounts: boolean,
): Summary | null {
  const parts = [
    { label: t('compare.expenses'), wording: summaryPart(expense, 'expense', hideAmounts) },
    { label: t('compare.incomes'), wording: summaryPart(income, 'income', hideAmounts) },
  ].flatMap((p) => (p.wording ? [{ label: p.label, wording: p.wording }] : []));
  if (parts.length === 0) return null;
  return { basis: t('compare.basis', { what: basisLong(basis, previous) }), parts };
}
