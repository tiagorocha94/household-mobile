// The optional abilities of the household server (household-webapp's `features` in /info). An
// older server does not report any, and one that does lists only what it can do. The phone uses an
// ability only when the server lists it: a server ignores a field it does not know and still says
// ok, so sending it anyway would lose the data without any sign.

export const FEATURE_NAMES = ['tags'] as const;

export type FeatureName = (typeof FEATURE_NAMES)[number];

/** The features a server's /info answer lists; none when it says nothing usable (an older server). */
export function parseServerFeatures(body: unknown): FeatureName[] {
  if (typeof body !== 'object' || body === null) return [];
  const list = (body as Record<string, unknown>).features;
  if (!Array.isArray(list)) return [];
  return FEATURE_NAMES.filter((name) => list.includes(name));
}

/** The features kept from the last answer (JSON text); none when nothing usable was kept. */
export function parseKeptFeatures(stored: string | null): FeatureName[] {
  if (!stored) return [];
  try {
    return parseServerFeatures({ features: JSON.parse(stored) });
  } catch {
    return [];
  }
}
