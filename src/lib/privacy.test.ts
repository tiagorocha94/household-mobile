import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './storage/memory.ts';
import { HIDE_AMOUNTS_KEY, loadHideAmounts, parseHideAmounts, saveHideAmounts } from './privacy.ts';

describe('amount visibility', () => {
  it('defaults to showing amounts and rejects unknown values', () => {
    expect(parseHideAmounts(null)).toBe(false);
    expect(parseHideAmounts('false')).toBe(false);
    expect(parseHideAmounts('yes')).toBe(false);
    expect(parseHideAmounts('true')).toBe(true);
  });

  it('stores the choice in phone settings', async () => {
    const storage = new MemoryStorage();
    expect(await loadHideAmounts(storage)).toBe(false);
    await saveHideAmounts(storage, true);
    expect(await storage.getSetting(HIDE_AMOUNTS_KEY)).toBe('true');
    expect(await loadHideAmounts(storage)).toBe(true);
    await saveHideAmounts(storage, false);
    expect(await loadHideAmounts(storage)).toBe(false);
  });
});
