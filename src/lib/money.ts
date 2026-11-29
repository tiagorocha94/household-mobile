// Money is integer cents everywhere. Euros appear only when the person types an
// amount and when one is shown. Typed text is parsed as text, never as a float.

import { t } from './i18n/index.ts';

export type ParseEurosError =
  'empty' | 'invalid' | 'too-many-decimals' | 'not-positive' | 'too-large';

export type ParseEurosResult = { ok: true; cents: number } | { ok: false; error: ParseEurosError };

/** Up to 999 999 999,99 €, so cents stay far below Number.MAX_SAFE_INTEGER. */
const MAX_INTEGER_DIGITS = 9;

const AMOUNT = /^(\d+)(?:[.,](\d+))?$/;

/**
 * Parses an amount typed in euros into cents. Accepts `12,50` and `12.50`, at
 * most two decimals, greater than zero. No sign, thousands separator or
 * exponent.
 */
export function parseEuros(text: string): ParseEurosResult {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, error: 'empty' };
  const match = AMOUNT.exec(trimmed);
  if (!match) return { ok: false, error: 'invalid' };
  const whole = match[1].replace(/^0+(?=\d)/, '');
  const fraction = match[2] ?? '';
  if (fraction.length > 2) return { ok: false, error: 'too-many-decimals' };
  if (whole.length > MAX_INTEGER_DIGITS) return { ok: false, error: 'too-large' };
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (cents <= 0) return { ok: false, error: 'not-positive' };
  return { ok: true, cents };
}

/** A message for the person, for the form. */
export function describeParseError(error: ParseEurosError): string {
  switch (error) {
    case 'empty':
      return t('parse.empty');
    case 'invalid':
      return t('parse.invalid');
    case 'too-many-decimals':
      return t('parse.tooManyDecimals');
    case 'not-positive':
      return t('parse.notPositive');
    case 'too-large':
      return t('parse.tooLarge');
  }
}

// pt-PT only groups digits from five digits up by default; always grouping
// makes every amount look the same, as in household-webapp: 123456 is "1 234,56 €".
const euro = new Intl.NumberFormat('pt-PT', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: true,
});

/** Formats an amount in cents as euros for display. */
export function formatCents(cents: number): string {
  return euro.format(cents / 100);
}

const euroWhole = new Intl.NumberFormat('pt-PT', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: true,
  maximumFractionDigits: 0,
});

/** Formats cents as whole euros, rounded, for chart axes: 123456 is "1 235 €". */
export function formatWholeEuros(cents: number): string {
  return euroWhole.format(cents / 100);
}
