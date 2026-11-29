import { isDay } from '../date.ts';

export interface PendingNotificationTarget {
  recurringId: number;
  dueDate: string;
}

/** Returns the recurring occurrence encoded in a notification URL. */
export function pendingTargetFromNotificationUrl(value: string): PendingNotificationTarget | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'cashflow:' ||
      url.hostname !== 'pending' ||
      url.port !== '' ||
      url.username !== '' ||
      url.password !== '' ||
      url.search !== '' ||
      url.hash !== ''
    ) {
      return null;
    }

    const match = /^\/(\d+)\/(\d{4}-\d{2}-\d{2})$/.exec(url.pathname);
    if (!match) return null;
    const recurringId = Number(match[1]);
    const dueDate = match[2];
    return Number.isSafeInteger(recurringId) && recurringId > 0 && isDay(dueDate)
      ? { recurringId, dueDate }
      : null;
  } catch {
    return null;
  }
}
