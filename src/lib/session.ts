// The person's name: it comes from the server when the phone is enrolled, is
// kept in the settings table while the phone is connected, and is gone when it
// disconnects. It is never typed.
import { normalizePerson, type PersonResult } from './person.ts';
import type { Storage } from './storage/types.ts';
import { loadSyncConfig } from './sync/config.ts';

/** The settings key holding the person's lowercase name. */
export const PERSON_KEY = 'person';

/**
 * The name of the connected person, or null when the phone is not enrolled. A
 * name found without an enrolment (typed by an older version of the app, or
 * left over after a disconnect) is removed, as is one that is not a valid name.
 */
export async function loadPerson(storage: Storage): Promise<string | null> {
  const stored = await storage.getSetting(PERSON_KEY);
  const connected = (await loadSyncConfig(storage)) !== null;
  const result = stored ? normalizePerson(stored) : null;
  const valid = result !== null && result.ok && result.name === stored;
  if (connected && valid) return stored;
  if (stored) await clearPerson(storage);
  return null;
}

/** Validates the name the server gave and stores it. Nothing is stored when it is invalid. */
export async function savePerson(storage: Storage, input: string): Promise<PersonResult> {
  const result = normalizePerson(input);
  if (result.ok) await storage.setSetting(PERSON_KEY, result.name);
  return result;
}

/** Forgets the name (disconnecting). */
export async function clearPerson(storage: Storage): Promise<void> {
  await storage.setSetting(PERSON_KEY, '');
}
