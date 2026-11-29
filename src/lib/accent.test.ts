import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './storage/memory.ts';
import {
  ACCENT_CHOICES,
  ACCENT_KEY,
  applyAccent,
  loadAccent,
  parseAccent,
  saveAccent,
} from './accent.ts';

describe('accent choice', () => {
  it('reads known values and falls back to green', () => {
    for (const c of ACCENT_CHOICES) expect(parseAccent(c)).toBe(c);
    expect(parseAccent(null)).toBe('green');
    expect(parseAccent('orange')).toBe('green');
  });

  it('is stored in the settings', async () => {
    const storage = new MemoryStorage();
    expect(await loadAccent(storage)).toBe('green');
    await saveAccent(storage, 'purple');
    expect(await storage.getSetting(ACCENT_KEY)).toBe('purple');
    expect(await loadAccent(storage)).toBe('purple');
  });

  it('is put on the page', () => {
    const root = { dataset: {} } as unknown as HTMLElement;
    applyAccent('blue', root);
    expect(root.dataset.accent).toBe('blue');
  });
});
