// Tags on a movement (household-webapp ADR 025). They follow the server's rules exactly, so a tag
// the phone keeps is never refused: trimmed, lower case, inner spaces collapsed, at most 24
// characters, no comma, `|` or control character, no duplicates, at most 3 per movement, kept in
// alphabetical order. Pure: it checks and suggests, and keeps nothing.

/** The most tags one movement can carry. */
export const MAX_TAGS = 3;

/** The longest tag, in characters (not bytes). */
export const MAX_TAG_LENGTH = 24;

/** The most suggestions shown at once. */
const MAX_SUGGESTIONS = 8;

// A comma or `|` would break the server's CSV column; a control character is never a tag.
const FORBIDDEN = /[,|\u0000-\u001f\u007f]/u;

/** Why a typed tag cannot be used. */
export type TagProblem = 'empty' | 'too-long' | 'forbidden-character';

/** A tag as the server keeps it: trimmed, inner spaces collapsed, lower case. */
export function cleanTag(text: string): string {
  return text.trim().replace(/\s+/gu, ' ').toLowerCase();
}

/** Why the text cannot be a tag, or null when it can. The text is cleaned first. */
export function tagProblem(text: string): TagProblem | null {
  const tag = cleanTag(text);
  if (tag === '') return 'empty';
  if (FORBIDDEN.test(tag)) return 'forbidden-character';
  if ([...tag].length > MAX_TAG_LENGTH) return 'too-long';
  return null;
}

/**
 * Cleans a list of tags the way the server does: each one cleaned, the duplicates dropped, the rest
 * in alphabetical order. Throws when one is not usable or there are more than `MAX_TAGS`, so a bad
 * list never reaches the storage.
 */
export function normalizeTags(tags: readonly string[]): string[] {
  const clean = new Set<string>();
  for (const text of tags) {
    const problem = tagProblem(text);
    if (problem !== null) throw new Error(`invalid tag "${text}": ${problem}`);
    clean.add(cleanTag(text));
  }
  if (clean.size > MAX_TAGS) throw new Error(`at most ${MAX_TAGS} tags, got ${clean.size}`);
  return [...clean].sort(compareTags);
}

/** Plain order of the cleaned tags, the same as the server's, so both sides list them alike. */
function compareTags(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Reads the tags kept with a movement (JSON text); nothing usable gives none. */
export function parseTags(json: unknown): string[] {
  if (typeof json !== 'string' || json === '') return [];
  try {
    const list: unknown = JSON.parse(json);
    if (!Array.isArray(list) || !list.every((t) => typeof t === 'string')) return [];
    return normalizeTags(list as string[]);
  } catch {
    return [];
  }
}

/** The tags as the JSON that is kept; null for none. */
export function tagsJson(tags: readonly string[] | undefined): string | null {
  return tags === undefined || tags.length === 0 ? null : JSON.stringify(tags);
}

/** Lower case without accents, so "ferias" finds "férias". */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * The tags to offer while one is typed. `used` is every tag used before, most recently used first.
 * Tags already chosen are left out. Empty text lists them all; otherwise the ones that start with
 * what was typed come first, then the ones that contain it, each group keeping its order.
 */
export function suggestTags(
  used: readonly string[],
  typed: string,
  chosen: readonly string[] = [],
  limit: number = MAX_SUGGESTIONS,
): string[] {
  const needle = plain(cleanTag(typed));
  const skip = new Set(chosen.map(cleanTag));
  const starts: string[] = [];
  const contains: string[] = [];
  for (const tag of used) {
    if (skip.has(tag)) continue;
    const hay = plain(tag);
    if (needle === '') starts.push(tag);
    else if (hay.startsWith(needle)) starts.push(tag);
    else if (hay.includes(needle)) contains.push(tag);
  }
  return [...starts, ...contains].slice(0, limit);
}

/** Why a tag could not be added to the ones chosen. */
export type AddTagProblem = TagProblem | 'full';

/**
 * Adds the typed text to the chosen tags. Text that is already chosen changes nothing; an unusable
 * text or a fourth tag is refused with the reason. The result is cleaned and sorted.
 */
export function addTag(
  chosen: readonly string[],
  text: string,
): { ok: true; tags: string[] } | { ok: false; problem: AddTagProblem } {
  const problem = tagProblem(text);
  if (problem !== null) return { ok: false, problem };
  const tag = cleanTag(text);
  if (chosen.includes(tag)) return { ok: true, tags: [...chosen] };
  if (chosen.length >= MAX_TAGS) return { ok: false, problem: 'full' };
  return { ok: true, tags: normalizeTags([...chosen, tag]) };
}
