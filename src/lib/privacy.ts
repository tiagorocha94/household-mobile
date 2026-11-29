import type { Storage } from './storage/types.ts';

/** The phone-local choice to hide currency amounts on the overview and widgets. */
export const HIDE_AMOUNTS_KEY = 'hideAmounts';

/** Unknown or missing values keep amounts visible. */
export function parseHideAmounts(stored: string | null): boolean {
  return stored === 'true';
}

export async function loadHideAmounts(storage: Storage): Promise<boolean> {
  return parseHideAmounts(await storage.getSetting(HIDE_AMOUNTS_KEY));
}

export async function saveHideAmounts(storage: Storage, hide: boolean): Promise<void> {
  await storage.setSetting(HIDE_AMOUNTS_KEY, String(hide));
}
