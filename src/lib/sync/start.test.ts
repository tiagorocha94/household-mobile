import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../storage/memory.ts';
import { saveSyncConfig } from './config.ts';
import type { SyncRequest } from './protocol.ts';
import { startSync, type ForegroundSource } from './start.ts';
import type { SyncTransport } from './transport.ts';

function fakeTransport() {
  const sends: SyncRequest[] = [];
  const transport: SyncTransport = {
    async enrol() {
      throw new Error('not used');
    },
    async info() {
      return { kind: 'ok', body: { version: 'v1', syncApi: 1 } };
    },
    async send(_server, _token, request) {
      sends.push(request);
      return {
        kind: 'ok',
        body: { results: request.operations.map((o) => ({ syncId: o.syncId, status: 'ok' })) },
      };
    },
  };
  return { transport, sends };
}

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const input = { date: '2026-03-10', category: 'dining', amountCents: 100, note: null };

describe('startSync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('syncs what is waiting soon after the app opens', async () => {
    const storage = new MemoryStorage();
    await saveSyncConfig(storage, { server: 'https://pc.ts.net', token: 't' });
    await storage.addMovement(input);
    const { transport, sends } = fakeTransport();
    const sync = await startSync(storage, { transport, foreground: () => () => {} });
    await wait(1_100);
    expect(sends).toHaveLength(1);
    sync.stop();
  });

  it('syncs after a save made through the storage it hands out', async () => {
    const storage = new MemoryStorage();
    await saveSyncConfig(storage, { server: 'https://pc.ts.net', token: 't' });
    const { transport, sends } = fakeTransport();
    const sync = await startSync(storage, { transport, foreground: () => () => {} });
    await wait(1_100);
    expect(sends).toHaveLength(0);

    await sync.storage.addMovement(input);
    await wait(1_100);
    expect(sends).toHaveLength(1);
    sync.stop();
  });

  it('syncs when the app comes back to the foreground, and stops listening on stop()', async () => {
    const storage = new MemoryStorage();
    await saveSyncConfig(storage, { server: 'https://pc.ts.net', token: 't' });
    const { transport, sends } = fakeTransport();
    let comeBack: () => void = () => {};
    let stopped = false;
    const foreground: ForegroundSource = (cb) => {
      comeBack = cb;
      return () => {
        stopped = true;
      };
    };
    const sync = await startSync(storage, { transport, foreground });
    await wait(1_100);

    await storage.addMovement(input);
    comeBack();
    await wait(1_100);
    expect(sends).toHaveLength(1);

    sync.stop();
    expect(stopped).toBe(true);
  });

  it('never touches the network while the phone is not enrolled', async () => {
    const storage = new MemoryStorage();
    await storage.addMovement(input);
    const { transport, sends } = fakeTransport();
    const sync = await startSync(storage, { transport, foreground: () => () => {} });
    await sync.storage.addMovement(input);
    await wait(1_100);
    expect(sends).toEqual([]);
    expect(sync.engine.status()).toMatchObject({ phase: 'not-configured', pending: 2 });
    sync.stop();
  });

  it('connects, sends everything that is waiting, and lets screens follow the status', async () => {
    const storage = new MemoryStorage();
    for (let i = 0; i < 3; i++) await storage.addMovement(input);
    const sends: SyncRequest[] = [];
    const transport: SyncTransport = {
      async enrol() {
        return { kind: 'ok', token: 'secret', username: 'alice', deviceName: 'phone' };
      },
      async info() {
        return { kind: 'ok', body: { version: 'v1', syncApi: 1 } };
      },
      async send(_server, token, request) {
        expect(token).toBe('secret');
        sends.push(request);
        return {
          kind: 'ok',
          body: { results: request.operations.map((o) => ({ syncId: o.syncId, status: 'ok' })) },
        };
      },
    };
    const sync = await startSync(storage, { transport, foreground: () => () => {} });
    const seen: number[] = [];
    const unsubscribe = sync.subscribe((status) => seen.push(status.pending));
    expect(sync.engine.status()).toMatchObject({ phase: 'not-configured', pending: 3 });

    const result = await sync.connect('https://pc.ts.net', 'CODE');
    await wait(0);

    expect(result.ok).toBe(true);
    expect(sends.flatMap((r) => r.operations)).toHaveLength(3);
    expect(sync.engine.status()).toMatchObject({ phase: 'idle', pending: 0 });
    expect(seen).toContain(3);
    expect(seen.at(-1)).toBe(0);

    unsubscribe();
    const before = seen.length;
    await sync.storage.addMovement(input);
    await wait(1_100);
    expect(seen.length).toBe(before);
    sync.stop();
  });

  it('does not touch the settings when connecting fails, and disconnect forgets the server', async () => {
    const storage = new MemoryStorage();
    const transport: SyncTransport = {
      async enrol() {
        return { kind: 'invalid-code' };
      },
      async info() {
        return { kind: 'ok', body: { version: 'v1', syncApi: 1 } };
      },
      async send() {
        throw new Error('not used');
      },
    };
    const sync = await startSync(storage, { transport, foreground: () => () => {} });
    expect(await sync.connect('https://pc.ts.net', 'BAD')).toEqual({
      ok: false,
      error: 'invalid-code',
    });
    expect(sync.engine.status().phase).toBe('not-configured');

    await saveSyncConfig(storage, { server: 'https://pc.ts.net', token: 't' });
    await sync.engine.configChanged();
    expect(sync.engine.status().phase).toBe('idle');
    await sync.disconnect();
    expect(sync.engine.status().phase).toBe('not-configured');
    sync.stop();
  });
});
