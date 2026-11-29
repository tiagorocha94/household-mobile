// The app lock: off unless the person turned it on, then asked once when the app opens from
// closed. It uses the phone's own screen lock, so nothing about it is kept but the switch.
import { Capacitor } from '@capacitor/core';
import { t } from '../i18n/index.ts';
import type { Storage } from '../storage/types.ts';
import { CashflowLock } from './bridge.ts';

export const LOCK_ENABLED_KEY = 'lockEnabled';

export function parseLockEnabled(stored: string | null): boolean {
  return stored === 'true';
}

export async function loadLockEnabled(storage: Storage): Promise<boolean> {
  return parseLockEnabled(await storage.getSetting(LOCK_ENABLED_KEY));
}

export async function saveLockEnabled(storage: Storage, enabled: boolean): Promise<void> {
  await storage.setSetting(LOCK_ENABLED_KEY, String(enabled));
}

/** Whether the phone can ask for its screen lock. False in a browser. */
export async function lockAvailable(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    return (await CashflowLock.isAvailable()).available;
  } catch {
    return false;
  }
}

/** Asks for the phone's screen lock. False when it is cancelled, fails or cannot be shown. */
export async function askUnlock(): Promise<boolean> {
  try {
    const result = await CashflowLock.authenticate({
      title: t('lock.promptTitle'),
      description: t('lock.promptDescription'),
    });
    return result.success;
  } catch {
    return false;
  }
}

/**
 * Whether the app starts locked: only when the person turned the lock on and the phone still has
 * a screen lock to ask for. Without one the app opens, so the person is never locked out.
 */
export async function startsLocked(enabled: boolean): Promise<boolean> {
  return enabled && (await lockAvailable());
}
