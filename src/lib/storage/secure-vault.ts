import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import type { SecretVault } from './secret.ts';

/**
 * The phone's secure storage: values are encrypted with a key that stays in the
 * Android Keystore. Only runs on the phone, so it is verified by installing the
 * APK, not by unit tests.
 */
export function createSecureVault(): SecretVault {
  return {
    get: (key) => SecureStorage.getItem(key),
    set: (key, value) => SecureStorage.setItem(key, value),
    async remove(key) {
      await SecureStorage.removeItem(key);
    },
  };
}
