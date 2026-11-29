import type { Storage } from '../storage/types.ts';

export const NOTIFICATIONS_ENABLED_KEY = 'notificationsEnabled';

export function parseNotificationsEnabled(stored: string | null): boolean {
  return stored === 'true';
}

export async function loadNotificationsEnabled(storage: Storage): Promise<boolean> {
  return parseNotificationsEnabled(await storage.getSetting(NOTIFICATIONS_ENABLED_KEY));
}

export async function saveNotificationsEnabled(storage: Storage, enabled: boolean): Promise<void> {
  await storage.setSetting(NOTIFICATIONS_ENABLED_KEY, String(enabled));
}
