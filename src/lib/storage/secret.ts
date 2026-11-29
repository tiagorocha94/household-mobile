// Keeps chosen settings (the device token) out of the SQLite database and in a
// vault backed by the phone's secure storage. The screens and the sync code keep
// calling getSetting/setSetting as before; only the place the value lives changes.
import type { Storage } from './types.ts';

/** Where secrets live. A read of a missing secret gives null; a failure throws. */
export interface SecretVault {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/**
 * Wraps a storage so the settings named in `keys` are read from and written to
 * `vault` instead of the database.
 *
 * - A secret already in the database (stored by an earlier version) is moved to
 *   the vault the first time it is read, and the database copy is emptied. If
 *   the vault cannot take it, the database copy is kept and used, so nothing is
 *   lost.
 * - A secret the vault cannot give back (its key was lost, for example after a
 *   restore on another phone) reads as missing, so the app asks to connect
 *   again instead of failing.
 * - A write that the vault refuses throws; no plain copy is made.
 */
export function keepSecret(storage: Storage, vault: SecretVault, keys: readonly string[]): Storage {
  const secret = new Set(keys);
  const read = async (key: string): Promise<string | null> => {
    let stored: string | null = null;
    try {
      stored = await vault.get(key);
    } catch {
      stored = null;
    }
    if (stored) return stored;
    const legacy = await storage.getSetting(key);
    if (!legacy) return null;
    try {
      await vault.set(key, legacy);
      await storage.setSetting(key, '');
    } catch {
      // Keep the database copy until the vault works.
    }
    return legacy;
  };
  const write = async (key: string, value: string): Promise<void> => {
    if (value === '') await vault.remove(key);
    else await vault.set(key, value);
    await storage.setSetting(key, '');
  };
  return new Proxy(storage, {
    get(target, property) {
      const value = Reflect.get(target, property) as unknown;
      if (typeof value !== 'function') return value;
      if (property === 'getSetting') {
        return async (key: string) => (secret.has(key) ? read(key) : target.getSetting(key));
      }
      if (property === 'setSetting') {
        return async (key: string, text: string) =>
          secret.has(key) ? write(key, text) : target.setSetting(key, text);
      }
      return (value as (...args: unknown[]) => unknown).bind(target);
    },
  });
}
