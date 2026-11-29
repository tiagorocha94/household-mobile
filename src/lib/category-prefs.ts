// Per-phone category choices: an on/off switch for each category and a monthly
// limit for each expense category. The categories themselves (names, icons, colours) are fixed in
// categories.ts; only these two choices differ between phones. They are kept in
// the settings table as one JSON value and are never exported.
import { sortByOrder, type CategoryOrder } from './category-order.ts';
import type { Category } from './categories.ts';
import { describeParseError, parseEuros } from './money.ts';
import type { Storage } from './storage/types.ts';

/** The settings key holding the choices. */
export const PREFS_KEY = 'category_prefs';

/** What one phone chose for one category. A missing field means the default. */
interface CategoryPref {
  /** Monthly limit in cents; missing means no limit. */
  limitCents?: number;
  /** False hides the category from the add form and its limit; missing means on. */
  enabled?: boolean;
}

/** Choices by category name. */
export type CategoryPrefs = Readonly<Record<string, CategoryPref>>;

function validLimit(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/**
 * Reads stored JSON. Anything unreadable or invalid is ignored, so a damaged
 * value falls back to the defaults instead of breaking the app.
 */
export function parsePrefs(json: string | null): CategoryPrefs {
  if (json === null) return {};
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return {};
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const prefs: Record<string, CategoryPref> = {};
  for (const [name, value] of Object.entries(raw)) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) continue;
    const v = value as Record<string, unknown>;
    const pref: CategoryPref = {};
    if (validLimit(v.limitCents)) pref.limitCents = v.limitCents;
    if (v.enabled === false) pref.enabled = false;
    if (Object.keys(pref).length > 0) prefs[name] = pref;
  }
  return prefs;
}

/** The choices of one category with a change applied; defaults are not stored. */
export function withPref(
  prefs: CategoryPrefs,
  name: string,
  change: { limitCents?: number | null; enabled?: boolean },
): CategoryPrefs {
  const next: CategoryPref = { ...prefs[name] };
  if (change.limitCents === null) delete next.limitCents;
  else if (change.limitCents !== undefined) next.limitCents = change.limitCents;
  if (change.enabled === true) delete next.enabled;
  else if (change.enabled === false) next.enabled = false;
  const { [name]: _old, ...rest } = prefs;
  return Object.keys(next).length > 0 ? { ...rest, [name]: next } : rest;
}

/**
 * The static categories with this phone's limits and switches applied, in the
 * one order every screen uses: the enabled ones in this phone's order (the
 * fixed list's order until it is changed), then the switched-off ones in that
 * same order.
 */
export function applyPrefs(
  categories: readonly Category[],
  prefs: CategoryPrefs,
  order: CategoryOrder = [],
): Category[] {
  const merged = sortByOrder(categories, order).map((c) => {
    const pref = prefs[c.name];
    const merged: Category = { ...c, enabled: pref?.enabled !== false };
    // Only expenses have limits; a stored income limit is ignored.
    if (c.direction === 'expense' && pref?.limitCents !== undefined) {
      merged.monthlyLimitCents = pref.limitCents;
    }
    return merged;
  });
  return [...merged.filter((c) => c.enabled), ...merged.filter((c) => !c.enabled)];
}

/** The result of reading a typed limit: empty means "no limit". */
export type LimitInput = { ok: true; limitCents: number | null } | { ok: false; message: string };

/** Reads a typed limit in euros. Empty clears it; zero or an invalid amount is refused. */
export function parseLimitInput(text: string): LimitInput {
  if (text.trim() === '') return { ok: true, limitCents: null };
  const result = parseEuros(text);
  if (!result.ok) return { ok: false, message: describeParseError(result.error) };
  return { ok: true, limitCents: result.cents };
}

/** Loads this phone's choices. */
export async function loadPrefs(storage: Storage): Promise<CategoryPrefs> {
  return parsePrefs(await storage.getSetting(PREFS_KEY));
}

/** Stores this phone's choices. */
export async function savePrefs(storage: Storage, prefs: CategoryPrefs): Promise<void> {
  await storage.setSetting(PREFS_KEY, JSON.stringify(prefs));
}
