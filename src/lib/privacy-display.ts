import { t } from './i18n/index.ts';
import { formatCents } from './money.ts';

/**
 * The made-up figure drawn, blurred, in place of a hidden amount. The real amount never reaches the
 * screen, so it cannot be read from the text, by a screen reader or from a copy of the page.
 */
export const PLACEHOLDER_CENTS = 88888;

/** The placeholder as text, formatted like a real amount. */
export const placeholderAmount = (): string => formatCents(PLACEHOLDER_CENTS);

/** Formats an amount for a sentence that follows the hide-amounts setting. */
export function displayAmount(cents: number, hide: boolean): string {
  return hide ? t('privacy.hiddenAmount') : formatCents(cents);
}
