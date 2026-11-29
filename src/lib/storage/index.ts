import { Capacitor } from '@capacitor/core';
import { MemoryStorage } from './memory.ts';
import { TOKEN_KEY } from '../sync/config.ts';
import { keepSecret } from './secret.ts';
import { SqliteStorage } from './sqlite.ts';
import type { Storage } from './types.ts';

export type { Storage } from './types.ts';

/**
 * Opens the app's storage: SQLite on the phone (with the device token in secure storage), in memory in a browser (where
 * nothing survives a reload, which is fine for development).
 */
export async function openStorage(): Promise<Storage> {
  if (Capacitor.isNativePlatform()) {
    const { openCapacitorDriver } = await import('./capacitor-driver.ts');
    const { createSecureVault } = await import('./secure-vault.ts');
    const storage = await SqliteStorage.open(await openCapacitorDriver());
    // The device token lives in the Android Keystore, not in the database.
    return keepSecret(storage, createSecureVault(), [TOKEN_KEY]);
  }
  return new MemoryStorage();
}
