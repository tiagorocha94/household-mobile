// How a schedule is said to the person ("Every month, day 1").
import { formatDay } from './date.ts';
import { t } from './i18n/index.ts';
import type { Recurring } from './types.ts';

/** "Every month, day 15" or "Every year, 12 Mar". */
export function scheduleText(r: Pick<Recurring, 'frequency' | 'startDate'>): string {
  return r.frequency === 'monthly'
    ? t('recurring.everyMonth', { day: String(Number(r.startDate.slice(8))) })
    : t('recurring.everyYear', { date: formatDay(r.startDate) });
}
