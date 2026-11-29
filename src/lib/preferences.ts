// Everything the app remembers about how the person likes it, read in one go at start-up.
import { loadOrder } from './category-order.ts';
import { loadPrefs, type CategoryPrefs } from './category-prefs.ts';
import { loadChoice, type LanguageChoice } from './i18n/preference.ts';
import { loadAccent, type AccentChoice } from './accent.ts';
import { loadTheme, type ThemeChoice } from './theme.ts';
import { loadHideAmounts } from './privacy.ts';
import { loadSimplified } from './simplified.ts';
import { loadNotificationsEnabled } from './notifications/preferences.ts';
import { loadLockEnabled } from './lock/lock.ts';
import type { Storage } from './storage/types.ts';

export interface Preferences {
  categoryPrefs: CategoryPrefs;
  categoryOrder: string[];
  language: LanguageChoice;
  theme: ThemeChoice;
  accent: AccentChoice;
  hideAmounts: boolean;
  simplified: boolean;
  notificationsEnabled: boolean;
  lockEnabled: boolean;
}

/** Reads every preference from the storage. */
export async function loadPreferences(storage: Storage): Promise<Preferences> {
  return {
    categoryPrefs: await loadPrefs(storage),
    categoryOrder: await loadOrder(storage),
    language: await loadChoice(storage),
    theme: await loadTheme(storage),
    accent: await loadAccent(storage),
    hideAmounts: await loadHideAmounts(storage),
    simplified: await loadSimplified(storage),
    notificationsEnabled: await loadNotificationsEnabled(storage),
    lockEnabled: await loadLockEnabled(storage),
  };
}
