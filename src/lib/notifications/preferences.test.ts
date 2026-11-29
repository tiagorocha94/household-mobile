import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../storage/memory.ts';
import {
  loadNotificationsEnabled,
  NOTIFICATIONS_ENABLED_KEY,
  parseNotificationsEnabled,
  saveNotificationsEnabled,
} from './preferences.ts';

describe('notification preference', () => {
  it('defaults to off and treats unknown values as off', () => {
    expect(parseNotificationsEnabled(null)).toBe(false);
    expect(parseNotificationsEnabled('false')).toBe(false);
    expect(parseNotificationsEnabled('yes')).toBe(false);
    expect(parseNotificationsEnabled('true')).toBe(true);
  });

  it('stores the opt-in choice in phone settings', async () => {
    const storage = new MemoryStorage();
    expect(await loadNotificationsEnabled(storage)).toBe(false);
    await saveNotificationsEnabled(storage, true);
    expect(await storage.getSetting(NOTIFICATIONS_ENABLED_KEY)).toBe('true');
    expect(await loadNotificationsEnabled(storage)).toBe(true);
    await saveNotificationsEnabled(storage, false);
    expect(await loadNotificationsEnabled(storage)).toBe(false);
  });
});
