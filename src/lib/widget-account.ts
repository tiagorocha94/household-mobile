// What the "In my account" widget shows, worked out from the balance the app last read. The phone's
// side only draws it: the widget never reads the server and never works anything out itself, except
// how old the figure is, because that changes while the app stays closed.
import type { UnsentEffect } from './account-balance.ts';
import type { BalanceSnapshot } from './balance-load.ts';
import { t } from './i18n/index.ts';
import { formatCents } from './money.ts';

export interface WidgetAccount {
  label: string;
  /** The figure, or the hidden word; null when there is none (not connected, or nothing yet). */
  amount: string | null;
  /** True while amounts are hidden: the widget then offers a tap to show `amountReal`. */
  hidden: boolean;
  /** The figure whether or not amounts are hidden; null when there is none. */
  amountReal: string | null;
  /** What replaces the figure when there is none. */
  none: string;
  /** What to say under the figure when it is not just "updated": "may differ", "2 unsent". */
  note: string;
  /** "est." when the figure includes movements not sent yet, or may differ; otherwise empty. */
  badge: string;
  /** The day the figure was read (YYYY-MM-DD on this phone); empty when unknown. */
  readDay: string;
  /** The wording of the age, kept here so it follows the app's language; `{days}` is replaced. */
  updatedToday: string;
  updatedYesterday: string;
  updatedDaysAgo: string;
}

/** The calendar day of a time on this phone, as YYYY-MM-DD. */
export function localDay(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

/**
 * Formats the last balance read for the widget. `connected` is false when the phone is not
 * connected, which says so instead of showing an old figure.
 */
export function buildWidgetAccount(
  snapshot: BalanceSnapshot | null,
  unsent: UnsentEffect,
  hide: boolean,
  connected: boolean,
): WidgetAccount {
  const base = {
    label: t('balance.label'),
    updatedToday: t('widget.updatedToday'),
    updatedYesterday: t('widget.updatedYesterday'),
    updatedDaysAgo: t('widget.updatedDaysAgo'),
  };
  if (!connected) {
    return {
      ...base,
      amount: null,
      hidden: false,
      amountReal: null,
      none: '—',
      note: t('widget.accountConnect'),
      badge: '',
      readDay: '',
    };
  }
  if (snapshot === null || snapshot.balanceCents === null) {
    return {
      ...base,
      amount: null,
      hidden: false,
      amountReal: null,
      none: '—',
      note: t('balance.none'),
      badge: '',
      readDay: '',
    };
  }
  const real = formatCents(snapshot.balanceCents + unsent.netCents);
  const estimate = unsent.differs || unsent.unsent > 0;
  return {
    ...base,
    amount: hide ? t('privacy.hiddenAmount') : real,
    hidden: hide,
    amountReal: real,
    none: '—',
    note: unsent.differs
      ? t('balance.mayDiffer')
      : unsent.unsent > 0
        ? t('balance.unsent', { n: String(unsent.unsent) })
        : '',
    badge: estimate ? t('widget.estimate') : '',
    readDay: localDay(snapshot.readAt),
  };
}
