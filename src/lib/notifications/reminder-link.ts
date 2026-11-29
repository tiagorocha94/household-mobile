import { isMonth } from '../date.ts';
import type { ReminderTarget } from './detail-reminders.ts';

/** The URL a reminder opens: `cashflow://reminder/details/2026-11` or `.../snapshot/12`. */
export function reminderUrl(target: ReminderTarget): string {
  return target.kind === 'details'
    ? `cashflow://reminder/details/${target.month}`
    : `cashflow://reminder/snapshot/${target.movementId}`;
}

/** Returns what a reminder's URL opens, or null when it is not one. */
export function reminderTargetFromUrl(value: string): ReminderTarget | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'cashflow:' ||
      url.hostname !== 'reminder' ||
      url.port !== '' ||
      url.username !== '' ||
      url.password !== '' ||
      url.search !== '' ||
      url.hash !== ''
    ) {
      return null;
    }
    const details = /^\/details\/(\d{4}-\d{2})$/.exec(url.pathname);
    if (details) return isMonth(details[1]) ? { kind: 'details', month: details[1] } : null;
    const snapshot = /^\/snapshot\/(\d+)$/.exec(url.pathname);
    if (snapshot) {
      const movementId = Number(snapshot[1]);
      return Number.isSafeInteger(movementId) && movementId > 0
        ? { kind: 'snapshot', movementId }
        : null;
    }
    return null;
  } catch {
    return null;
  }
}
