// The person's language choice: follow the phone, or force English or
// Portuguese. Kept on this phone in the settings table, never exported.
import type { Storage } from '../storage/types.ts';
import { detectLocale, type Locale } from './index.ts';

export type LanguageChoice = 'system' | Locale;

/** The settings key holding the choice. */
export const LANGUAGE_KEY = 'language';

const LANGUAGE_CHOICES: readonly LanguageChoice[] = ['system', 'en', 'pt'];

/** Reads a stored value; anything unknown, or nothing stored, means "system". */
export function parseChoice(stored: string | null): LanguageChoice {
  return LANGUAGE_CHOICES.find((c) => c === stored) ?? 'system';
}

/** The language to show: the choice itself, or the phone's language for "system". */
export function resolveLocale(choice: LanguageChoice, systemLanguages: readonly string[]): Locale {
  return choice === 'system' ? detectLocale(systemLanguages) : choice;
}

export async function loadChoice(storage: Storage): Promise<LanguageChoice> {
  return parseChoice(await storage.getSetting(LANGUAGE_KEY));
}

export async function saveChoice(storage: Storage, choice: LanguageChoice): Promise<void> {
  await storage.setSetting(LANGUAGE_KEY, choice);
}
