// The person's name is the username the server gave when the phone was enrolled.
// The app only validates the shape.

type PersonError = 'empty' | 'invalid';

export type PersonResult = { ok: true; name: string } | { ok: false; error: PersonError };

const VALID = /^[a-z][a-z0-9_-]{0,31}$/;

/**
 * Trims and lowercases typed input, then validates it: a lowercase letter
 * first, then lowercase letters, digits, `-` or `_`, 32 characters at most.
 */
export function normalizePerson(input: string): PersonResult {
  const name = input.trim().toLowerCase();
  if (name === '') return { ok: false, error: 'empty' };
  if (!VALID.test(name)) return { ok: false, error: 'invalid' };
  return { ok: true, name };
}

/** The stored lowercase name capitalised for the header: `alice` becomes `Alice`. */
export function displayName(name: string): string {
  return name === '' ? '' : name[0].toUpperCase() + name.slice(1);
}
