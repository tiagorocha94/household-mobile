// The person's theme choice: follow the phone, or force light or dark. Kept on
// this phone in the settings table, never sent. The colours themselves are the
// tokens in src/app.css; this only decides which set is on (`data-theme`).
import type { Storage } from './storage/types.ts';

export type ThemeChoice = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

/** The settings key holding the choice. */
export const THEME_KEY = 'theme';

const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

/** Reads a stored value; anything unknown, or nothing stored, means "system". */
export function parseTheme(stored: string | null): ThemeChoice {
  return THEME_CHOICES.find((c) => c === stored) ?? 'system';
}

/** The theme to show: the choice itself, or the phone's for "system". */
export function resolveTheme(choice: ThemeChoice, systemDark: boolean): Theme {
  return choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;
}

export async function loadTheme(storage: Storage): Promise<ThemeChoice> {
  return parseTheme(await storage.getSetting(THEME_KEY));
}

export async function saveTheme(storage: Storage, choice: ThemeChoice): Promise<void> {
  await storage.setSetting(THEME_KEY, choice);
}

const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Whether the phone is set to dark. */
export function systemPrefersDark(): boolean {
  return typeof matchMedia === 'function' && matchMedia(DARK_QUERY).matches;
}

/** Calls `callback` when the phone switches between light and dark; returns how to stop. */
export function watchSystemTheme(callback: () => void): () => void {
  if (typeof matchMedia !== 'function') return () => {};
  const query = matchMedia(DARK_QUERY);
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

/** Puts a theme on the page. */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = theme;
}
