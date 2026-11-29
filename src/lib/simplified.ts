import type { Storage } from './storage/types.ts';

/** The phone-local choice to show less on each page (docs/design/cashflow.md, "Simplified view"). */
const SIMPLIFIED_KEY = 'simplifiedView';

/** Unknown or missing values keep every page as it is. */
function parseSimplified(stored: string | null): boolean {
  return stored === 'true';
}

export async function loadSimplified(storage: Storage): Promise<boolean> {
  return parseSimplified(await storage.getSetting(SIMPLIFIED_KEY));
}

export async function saveSimplified(storage: Storage, simplified: boolean): Promise<void> {
  await storage.setSetting(SIMPLIFIED_KEY, String(simplified));
}
