import type { Direction } from './types.ts';

/** The path of a plain Cashflow widget URL (`cashflow://widget/<path>`), or null for any other. */
function widgetPath(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'cashflow:' ||
      url.hostname !== 'widget' ||
      url.port !== '' ||
      url.username !== '' ||
      url.password !== '' ||
      url.search !== '' ||
      url.hash !== ''
    ) {
      return null;
    }
    return url.pathname;
  } catch {
    return null;
  }
}

/** Returns the direction encoded by a Cashflow home-screen widget URL. */
export function widgetActionFromUrl(value: string): Direction | null {
  const path = widgetPath(value);
  if (path === '/add-expense') return 'expense';
  if (path === '/add-income') return 'income';
  return null;
}

/** True for the link a Goals widget opens: `cashflow://widget/goals`. */
export function widgetOpensGoals(value: string): boolean {
  return widgetPath(value) === '/goals';
}
