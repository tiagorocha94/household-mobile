import { saveSimplified } from './simplified.ts';
import { describe, expect, it } from 'vitest';
import { loadPreferences } from './preferences.ts';
import { MemoryStorage } from './storage/memory.ts';
import { saveTheme } from './theme.ts';
import { saveAccent } from './accent.ts';
import { saveHideAmounts } from './privacy.ts';
import { saveChoice } from './i18n/preference.ts';
import { saveNotificationsEnabled } from './notifications/preferences.ts';

describe('loadPreferences', () => {
  it('gives the defaults on a new install', async () => {
    expect(await loadPreferences(new MemoryStorage())).toEqual({
      categoryPrefs: {},
      categoryOrder: [],
      language: 'system',
      theme: 'system',
      accent: 'green',
      hideAmounts: false,
      simplified: false,
      notificationsEnabled: false,
      lockEnabled: false,
    });
  });

  it('reads back what was saved', async () => {
    const storage = new MemoryStorage();
    await saveTheme(storage, 'dark');
    await saveAccent(storage, 'blue');
    await saveHideAmounts(storage, true);
    await saveSimplified(storage, true);
    await saveChoice(storage, 'pt');
    await saveNotificationsEnabled(storage, true);

    const loaded = await loadPreferences(storage);
    expect(loaded).toMatchObject({
      language: 'pt',
      theme: 'dark',
      accent: 'blue',
      hideAmounts: true,
      simplified: true,
      notificationsEnabled: true,
      lockEnabled: false,
    });
  });
});
