// Words for the goals screens that depend on the clock and the numbers.
import { formatMonthShort } from './date.ts';
import { getLocale } from './i18n/index.ts';

/** When the goals were read, in the form the screen needs to say it. */
export interface ReadStamp {
  /** True when it was today, so the date is not needed. */
  today: boolean;
  /** The time of day, such as `09:12`. */
  time: string;
  /** The date, such as `7 Nov`. */
  date: string;
}

/** Describes `readAt` (an ISO time) as seen on `now`. Null when `readAt` is not a time. */
export function readStamp(readAt: string, now: Date): ReadStamp | null {
  const at = new Date(readAt);
  if (Number.isNaN(at.getTime())) return null;
  const tag = getLocale() === 'pt' ? 'pt-PT' : 'en-GB';
  const time = new Intl.DateTimeFormat(tag, { hour: '2-digit', minute: '2-digit' }).format(at);
  const month = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}`;
  const date = `${at.getDate()} ${formatMonthShort(month)}`;
  const dayOf = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  return { today: dayOf(at) === dayOf(now), time, date };
}
