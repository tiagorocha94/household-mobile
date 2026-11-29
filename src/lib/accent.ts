// The person's accent colour: the "main" colour (buttons, links, the current
// place). A few are offered, each with a set for the light theme and one for the
// dark one (src/app.css, "Accents"); a test checks they are readable in both.
// Kept on this phone in the settings table, never sent.
import type { Storage } from './storage/types.ts';

export type AccentChoice = 'green' | 'blue' | 'purple' | 'pink';

/** The settings key holding the choice. */
export const ACCENT_KEY = 'accent';

export const ACCENT_CHOICES: readonly AccentChoice[] = ['green', 'blue', 'purple', 'pink'];

/** Reads a stored value; anything unknown, or nothing stored, means green. */
export function parseAccent(stored: string | null): AccentChoice {
  return ACCENT_CHOICES.find((c) => c === stored) ?? 'green';
}

export async function loadAccent(storage: Storage): Promise<AccentChoice> {
  return parseAccent(await storage.getSetting(ACCENT_KEY));
}

export async function saveAccent(storage: Storage, choice: AccentChoice): Promise<void> {
  await storage.setSetting(ACCENT_KEY, choice);
}

/** Puts an accent on the page. */
export function applyAccent(
  accent: AccentChoice,
  root: HTMLElement = document.documentElement,
): void {
  root.dataset.accent = accent;
}
