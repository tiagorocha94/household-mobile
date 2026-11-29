import { isDay } from '../date.ts';

/** Returns the date encoded in an automatic-movements notification URL. */
export function automaticMovementsDateFromNotificationUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'cashflow:' ||
      url.hostname !== 'automatic' ||
      url.port !== '' ||
      url.username !== '' ||
      url.password !== '' ||
      url.search !== '' ||
      url.hash !== ''
    ) {
      return null;
    }

    const match = /^\/(\d{4}-\d{2}-\d{2})$/.exec(url.pathname);
    if (!match || !isDay(match[1])) return null;
    return match[1];
  } catch {
    return null;
  }
}
