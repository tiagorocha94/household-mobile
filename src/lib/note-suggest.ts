// Suggestions for the note while it is typed: past notes of the same category.

/** How many characters must be typed before anything is suggested. */
const MIN_CHARS = 2;

/** The most suggestions shown at once. */
const MAX_SUGGESTIONS = 5;

/** Lower case without accents, so "cafe" finds "Café". */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * The past notes (given newest first) that contain what has been typed, once at
 * least two characters are typed: the ones that start with it first, then the
 * others, each group newest first. A note that is already exactly what was
 * typed is not suggested again.
 */
export function suggestNotes(
  notes: readonly string[],
  typed: string,
  limit: number = MAX_SUGGESTIONS,
): string[] {
  const needle = plain(typed.trim());
  if ([...needle].length < MIN_CHARS) return [];
  const starts: string[] = [];
  const contains: string[] = [];
  for (const note of notes) {
    const hay = plain(note);
    if (hay === needle) continue;
    if (hay.startsWith(needle)) starts.push(note);
    else if (hay.includes(needle)) contains.push(note);
  }
  return [...starts, ...contains].slice(0, limit);
}
