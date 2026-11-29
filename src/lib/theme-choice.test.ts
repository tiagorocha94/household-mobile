import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './storage/memory.ts';
import { applyTheme, loadTheme, parseTheme, resolveTheme, saveTheme, THEME_KEY } from './theme.ts';

describe('parseTheme', () => {
  it('accepts the three choices and treats anything else as system', () => {
    expect(parseTheme('light')).toBe('light');
    expect(parseTheme('dark')).toBe('dark');
    expect(parseTheme('system')).toBe('system');
    expect(parseTheme(null)).toBe('system');
    expect(parseTheme('sepia')).toBe('system');
  });
});

describe('resolveTheme', () => {
  it('follows the phone for system and ignores it otherwise', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe('the stored choice', () => {
  it('is system until chosen, then kept', async () => {
    const s = new MemoryStorage();
    expect(await loadTheme(s)).toBe('system');
    await saveTheme(s, 'dark');
    expect(await loadTheme(s)).toBe('dark');
    expect(await s.getSetting(THEME_KEY)).toBe('dark');
  });
});

describe('applyTheme', () => {
  it('sets data-theme on the element', () => {
    const root = { dataset: {} as Record<string, string> } as unknown as HTMLElement;
    applyTheme('dark', root);
    expect(root.dataset.theme).toBe('dark');
  });
});
