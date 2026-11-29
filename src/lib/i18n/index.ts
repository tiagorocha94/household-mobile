// A small translation layer: English and Portuguese (Portugal), chosen once at
// startup from the phone's language. No library: the texts are plain objects
// and `t` fills in `{name}` placeholders.
import { categoryNamesPt, groupNamesPt } from './category-names.ts';
import { en, type MessageKey } from './en.ts';
import { pt } from './pt.ts';

export type { MessageKey } from './en.ts';
export type Locale = 'en' | 'pt';

const messages: Record<Locale, Record<MessageKey, string>> = { en, pt };

/** Each language's own name, shown as is in both languages. */
export const LANGUAGE_NAMES: Record<Locale, string> = { en: 'English', pt: 'Português' };

let current: Locale = 'en';

/**
 * Picks the language from the phone's list of preferred languages (for example
 * `["pt-PT", "en-GB"]`): the first one that is Portuguese or English decides,
 * and anything else falls back to English.
 */
export function detectLocale(languages: readonly string[]): Locale {
  for (const tag of languages) {
    const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
    if (primary === 'pt') return 'pt';
    if (primary === 'en') return 'en';
  }
  return 'en';
}

/** The phone's preferred languages as the web view reports them. */
export function systemLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  if (navigator.languages && navigator.languages.length > 0) return navigator.languages;
  return navigator.language ? [navigator.language] : [];
}

/** Sets the language of every text shown from now on. */
export function setLocale(locale: Locale): void {
  current = locale;
  if (typeof document !== 'undefined')
    document.documentElement.lang = locale === 'pt' ? 'pt-PT' : 'en';
}

export function getLocale(): Locale {
  return current;
}

/** The text for a key in the current language, with `{name}` placeholders filled in. */
export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  return messages[current][key].replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
}

/**
 * What to show for a category name in the current language. The name stays the
 * identifier (stored and sent as is); a name without a translation, such as
 * one left by an older version, is shown as it is.
 */
export function categoryLabel(name: string): string {
  if (current !== 'pt' || !Object.prototype.hasOwnProperty.call(categoryNamesPt, name)) return name;
  return categoryNamesPt[name];
}

/** What to show for a budget group name in the current language, as categoryLabel does for categories. */
export function groupLabel(name: string): string {
  if (current !== 'pt' || !Object.prototype.hasOwnProperty.call(groupNamesPt, name)) return name;
  return groupNamesPt[name];
}
