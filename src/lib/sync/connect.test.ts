import { afterEach, describe, expect, it } from 'vitest';
import { serverModules, setServerModules } from '../server-modules.ts';
import { loadPerson } from '../session.ts';
import { MemoryStorage } from '../storage/memory.ts';
import { loadSyncConfig, saveSyncConfig } from './config.ts';
import { connect, disconnect } from './connect.ts';
import { loadServerModules } from './modules.ts';
import type { EnrolResult, InfoResult } from './responses.ts';
import type { SyncTransport } from './transport.ts';

function transportOf(info: InfoResult, enrol: EnrolResult): SyncTransport & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async info(server) {
      calls.push(`info ${server}`);
      return info;
    },
    async enrol(server, code) {
      calls.push(`enrol ${server} ${code}`);
      return enrol;
    },
    async send() {
      throw new Error('not used');
    },
  };
}

const okInfo: InfoResult = { kind: 'ok', body: { version: 'v1', syncApi: 1 } };
const okEnrol: EnrolResult = {
  kind: 'ok',
  token: 'secret',
  username: 'alice',
  deviceName: 'phone',
};

afterEach(() => setServerModules(null));

describe('connect and the modules of the server', () => {
  it('keeps the modules the server says it runs, and forgets them on disconnect', async () => {
    const storage = new MemoryStorage();
    const info: InfoResult = {
      kind: 'ok',
      body: { version: 'v1', syncApi: 1, modules: ['cashflow', 'goals'] },
    };
    await connect(storage, transportOf(info, okEnrol), 'https://pc.tailnet.ts.net', 'K7QD2-M9XWP');
    expect(await loadServerModules(storage)).toEqual(['cashflow', 'goals']);
    expect(serverModules()).toEqual(['cashflow', 'goals']);

    await disconnect(storage);
    expect(await loadServerModules(storage)).toBeNull();
    expect(serverModules()).toBeNull();
  });
});

describe('connect', () => {
  it('stores the server, the token and the name the server gave', async () => {
    const storage = new MemoryStorage();
    await storage.setSetting('person', 'someone');
    const transport = transportOf(okInfo, okEnrol);

    const result = await connect(
      storage,
      transport,
      ' https://pc.tailnet.ts.net/ ',
      ' K7QD2-M9XWP ',
    );

    expect(result).toEqual({ ok: true, username: 'alice', server: 'https://pc.tailnet.ts.net' });
    expect(await loadSyncConfig(storage)).toEqual({
      server: 'https://pc.tailnet.ts.net',
      token: 'secret',
    });
    expect(await loadPerson(storage)).toBe('alice');
    expect(transport.calls).toEqual([
      'info https://pc.tailnet.ts.net',
      'enrol https://pc.tailnet.ts.net K7QD2-M9XWP',
    ]);
  });

  it('checks the address and the code before any request', async () => {
    const storage = new MemoryStorage();
    const transport = transportOf(okInfo, okEnrol);
    const cases: [string, string, string][] = [
      ['', 'CODE', 'server-empty'],
      ['pc.ts.net', 'CODE', 'server-invalid'],
      ['http://pc.ts.net', 'CODE', 'server-not-https'],
      ['https://pc.ts.net', '  ', 'code-empty'],
    ];
    for (const [server, code, error] of cases) {
      expect(await connect(storage, transport, server, code)).toEqual({ ok: false, error });
    }
    expect(transport.calls).toEqual([]);
  });

  it('stores nothing when the code is refused', async () => {
    const storage = new MemoryStorage();
    const result = await connect(
      storage,
      transportOf(okInfo, { kind: 'invalid-code' }),
      'https://pc.ts.net',
      'WRONG',
    );
    expect(result).toEqual({ ok: false, error: 'invalid-code' });
    expect(await loadSyncConfig(storage)).toBeNull();
    expect(await storage.getSetting('person')).toBeNull();
  });

  it('refuses a server that speaks another version, before using the code', async () => {
    const transport = transportOf({ kind: 'ok', body: { version: 'v9', syncApi: 2 } }, okEnrol);
    const result = await connect(new MemoryStorage(), transport, 'https://pc.ts.net', 'CODE');
    expect(result).toEqual({ ok: false, error: 'incompatible' });
    expect(transport.calls).toEqual(['info https://pc.ts.net']);
  });

  it('reports why a request failed', async () => {
    const run = (info: InfoResult, enrol: EnrolResult = okEnrol) =>
      connect(new MemoryStorage(), transportOf(info, enrol), 'https://pc.ts.net', 'CODE');

    expect(await run({ kind: 'network' })).toEqual({ ok: false, error: 'network' });
    expect(await run({ kind: 'timeout' })).toEqual({ ok: false, error: 'timeout' });
    expect(await run({ kind: 'server-error', status: 503 })).toEqual({
      ok: false,
      error: 'server-error',
      status: 503,
    });
    expect(await run(okInfo, { kind: 'rate-limited', retryAfterMs: 4000 })).toEqual({
      ok: false,
      error: 'rate-limited',
      retryAfterMs: 4000,
    });
    expect(await run(okInfo, { kind: 'bad-answer' })).toEqual({ ok: false, error: 'bad-answer' });
  });

  it('refuses a username the app cannot use, and stores nothing', async () => {
    const storage = new MemoryStorage();
    const result = await connect(
      storage,
      transportOf(okInfo, { ...okEnrol, username: '1 bad name' }),
      'https://pc.ts.net',
      'CODE',
    );
    expect(result).toEqual({ ok: false, error: 'person-invalid' });
    expect(await loadSyncConfig(storage)).toBeNull();
  });

  it('lowercases the server username like the name field does', async () => {
    const storage = new MemoryStorage();
    await connect(
      storage,
      transportOf(okInfo, { ...okEnrol, username: 'Alice' }),
      'https://pc.ts.net',
      'C',
    );
    expect(await loadPerson(storage)).toBe('alice');
  });
});

describe('disconnect', () => {
  it('forgets the server, the token and the name but keeps queued changes', async () => {
    const storage = new MemoryStorage();
    await saveSyncConfig(storage, { server: 'https://pc.ts.net', token: 't' });
    await storage.setSetting('person', 'alice');
    await storage.addMovement({
      date: '2026-03-10',
      category: 'dining',
      amountCents: 100,
      note: null,
    });

    await disconnect(storage);

    expect(await loadSyncConfig(storage)).toBeNull();
    expect(await storage.getSetting('person')).toBe('');
    expect(await storage.countOperations()).toEqual({ pending: 1, attention: 0 });
  });
});
