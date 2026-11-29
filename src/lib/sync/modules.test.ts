import { afterEach, describe, expect, it } from 'vitest';
import { setServerModules, serverModules } from '../server-modules.ts';
import { MemoryStorage } from '../storage/memory.ts';
import { clearSyncConfig, GOALS_CACHE_KEY, saveSyncConfig } from './config.ts';
import { loadServerModules, refreshServerModules, rememberServerModules } from './modules.ts';
import type { InfoResult } from './responses.ts';

afterEach(() => setServerModules(null));

const connected = async () => {
  const storage = new MemoryStorage();
  await saveSyncConfig(storage, { server: 'https://pc.ts.net', token: 'tok' });
  return storage;
};
const answering = (answer: InfoResult) => ({ info: async () => answer });

describe('rememberServerModules', () => {
  it('keeps what the server said, in memory and on the phone', async () => {
    const storage = new MemoryStorage();
    const modules = await rememberServerModules(storage, { modules: ['cashflow', 'goals'] });
    expect(modules).toEqual(['cashflow', 'goals']);
    expect(serverModules()).toEqual(['cashflow', 'goals']);
    expect(await loadServerModules(storage)).toEqual(['cashflow', 'goals']);
  });

  it('forgets them when the server says nothing about modules', async () => {
    const storage = new MemoryStorage();
    await rememberServerModules(storage, { modules: ['cashflow'] });
    await rememberServerModules(storage, { version: 'v0.1.0', syncApi: 1 });
    expect(serverModules()).toBeNull();
    expect(await loadServerModules(storage)).toBeNull();
  });
});

describe('the goals kept on the phone', () => {
  it('are dropped when the server does not run goals', async () => {
    const storage = new MemoryStorage();
    await storage.setSetting(GOALS_CACHE_KEY, '{"goals":[]}');
    await rememberServerModules(storage, { modules: ['cashflow', 'goals'] });
    expect(await storage.getSetting(GOALS_CACHE_KEY)).toBe('{"goals":[]}');
    await rememberServerModules(storage, { modules: ['cashflow'] });
    expect(await storage.getSetting(GOALS_CACHE_KEY)).toBe('');
  });

  it('are kept when the server does not say (an older server runs everything)', async () => {
    const storage = new MemoryStorage();
    await storage.setSetting(GOALS_CACHE_KEY, '{"goals":[]}');
    await rememberServerModules(storage, { version: 'v0.1.0', syncApi: 1 });
    expect(await storage.getSetting(GOALS_CACHE_KEY)).toBe('{"goals":[]}');
  });
});

describe('loadServerModules', () => {
  it('is null when nothing was kept or what was kept is not a list', async () => {
    const storage = new MemoryStorage();
    expect(await loadServerModules(storage)).toBeNull();
    await storage.setSetting('server.modules', '{broken');
    expect(await loadServerModules(storage)).toBeNull();
    await storage.setSetting('server.modules', '"cashflow"');
    expect(await loadServerModules(storage)).toBeNull();
  });
});

describe('refreshServerModules', () => {
  it('asks the server and keeps the answer', async () => {
    const storage = await connected();
    const answer = await refreshServerModules(
      storage,
      answering({ kind: 'ok', body: { version: 'v1', syncApi: 1, modules: ['savings'] } }),
    );
    expect(answer).toEqual({ modules: ['savings'] });
    expect(await loadServerModules(storage)).toEqual(['savings']);
  });

  it('leaves what was kept as it is when the server cannot be reached', async () => {
    const storage = await connected();
    await rememberServerModules(storage, { modules: ['cashflow'] });
    expect(await refreshServerModules(storage, answering({ kind: 'network' }))).toBeUndefined();
    expect(await loadServerModules(storage)).toEqual(['cashflow']);
  });

  it('does nothing when the phone is not connected', async () => {
    const storage = new MemoryStorage();
    let asked = false;
    const answer = await refreshServerModules(storage, {
      info: async () => {
        asked = true;
        return { kind: 'network' } as const;
      },
    });
    expect(answer).toBeUndefined();
    expect(asked).toBe(false);
  });
});

describe('disconnecting', () => {
  it('clears the modules that were kept', async () => {
    const storage = await connected();
    await rememberServerModules(storage, { modules: ['cashflow'] });
    await clearSyncConfig(storage);
    expect(await loadServerModules(storage)).toBeNull();
  });
});
