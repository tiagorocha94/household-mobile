import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../storage/memory.ts';
import { loadLockEnabled, parseLockEnabled, saveLockEnabled, startsLocked } from './lock.ts';

describe('the lock setting', () => {
  it('is off unless it was turned on', async () => {
    expect(parseLockEnabled(null)).toBe(false);
    expect(parseLockEnabled('false')).toBe(false);
    expect(parseLockEnabled('yes')).toBe(false);
    expect(await loadLockEnabled(new MemoryStorage())).toBe(false);
  });

  it('keeps what was chosen', async () => {
    const storage = new MemoryStorage();
    await saveLockEnabled(storage, true);
    expect(await loadLockEnabled(storage)).toBe(true);
    await saveLockEnabled(storage, false);
    expect(await loadLockEnabled(storage)).toBe(false);
  });

  it('never starts locked in a browser, whatever the setting says', async () => {
    expect(await startsLocked(true)).toBe(false);
    expect(await startsLocked(false)).toBe(false);
  });
});
