import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryStorage } from '../storage/memory.ts';
import type { PendingOperation } from '../storage/types.ts';
import { saveSyncConfig } from './config.ts';
import { LAST_SYNC_KEY, SyncEngine, type SyncStatus, type Timers } from './engine.ts';
import type { SyncRequest } from './protocol.ts';
import type { InfoResult, SendResult } from './responses.ts';
import type { SyncTransport } from './transport.ts';

const SERVER = 'https://pc.ts.net';

/** A clock and timers the test moves by hand. */
class FakeClock implements Timers {
  time = 1_000_000;
  private timers: { at: number; fn: () => void; live: boolean }[] = [];
  now = () => this.time;
  set(fn: () => void, ms: number) {
    const timer = { at: this.time + ms, fn, live: true };
    this.timers.push(timer);
    return () => {
      timer.live = false;
    };
  }
  get waiting(): number {
    return this.timers.filter((t) => t.live).length;
  }
  /** Moves time forward, running the timers that come due in order. */
  async advance(ms: number): Promise<void> {
    const end = this.time + ms;
    for (;;) {
      const due = this.timers.filter((t) => t.live && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      due.live = false;
      this.time = due.at;
      due.fn();
      await settle();
    }
    this.time = end;
  }
}

/** Lets pending promises finish. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const ok = (body: unknown): SendResult => ({ kind: 'ok', body });
const info = (syncApi = 1): InfoResult => ({ kind: 'ok', body: { version: 'v1', syncApi } });

/** Answers every operation as applied. */
const acceptAll = (request: SyncRequest): SendResult =>
  ok({ results: request.operations.map((o) => ({ syncId: o.syncId, status: 'ok' })) });

class FakeTransport implements SyncTransport {
  infoCalls = 0;
  sends: SyncRequest[] = [];
  infoReply: () => Promise<InfoResult> | InfoResult = () => info();
  sendReply: (request: SyncRequest) => Promise<SendResult> | SendResult = acceptAll;
  async enrol(): Promise<never> {
    throw new Error('not used');
  }
  async info(): Promise<InfoResult> {
    this.infoCalls += 1;
    return this.infoReply();
  }
  async send(_server: string, token: string, request: SyncRequest): Promise<SendResult> {
    expect(token).toBe('secret');
    this.sends.push(structuredClone(request));
    return this.sendReply(request);
  }
}

interface Fixture {
  storage: MemoryStorage;
  transport: FakeTransport;
  clock: FakeClock;
  engine: SyncEngine;
  statuses: SyncStatus[];
}

async function setup(configured = true): Promise<Fixture> {
  const storage = new MemoryStorage();
  const transport = new FakeTransport();
  const clock = new FakeClock();
  const statuses: SyncStatus[] = [];
  const engine = new SyncEngine({
    storage,
    transport,
    now: clock.now,
    timers: clock,
    onChange: (s) => statuses.push(s),
  });
  if (configured) await saveSyncConfig(storage, { server: SERVER, token: 'secret' });
  return { storage, transport, clock, engine, statuses };
}

const add = (storage: MemoryStorage, cents: number, note: string | null = null) =>
  storage.addMovement({ date: '2026-03-10', category: 'dining', amountCents: cents, note });

const pending = (storage: MemoryStorage): Promise<PendingOperation[]> =>
  storage.listPendingOperations(1000);

describe('SyncEngine', () => {
  let f: Fixture;
  beforeEach(async () => {
    f = await setup();
  });

  describe('a normal sync', () => {
    it('sends everything pending in one batch and clears the outbox', async () => {
      await add(f.storage, 100, 'a');
      await add(f.storage, 200);
      const result = await f.engine.run();

      expect(result).toEqual({ kind: 'done', sent: 2, rejected: 0 });
      expect(f.transport.sends).toHaveLength(1);
      expect(f.transport.sends[0].operations.map((o) => o.op)).toEqual(['upsert', 'upsert']);
      expect(f.transport.sends[0].operations[0]).toMatchObject({
        category: 'dining',
        date: '2026-03-10',
        amountCents: 100,
        description: 'a',
      });
      expect(await f.storage.countOperations()).toEqual({ pending: 0, attention: 0 });
      expect(f.engine.status()).toMatchObject({
        phase: 'idle',
        pending: 0,
        attention: 0,
        lastSyncAt: f.clock.time,
        problem: null,
      });
      expect(await f.storage.getSetting(LAST_SYNC_KEY)).toBe(String(f.clock.time));
    });

    it('does nothing, and asks nothing, when there is nothing to send', async () => {
      expect(await f.engine.run()).toEqual({ kind: 'skipped', why: 'nothing-to-send' });
      expect(f.transport.sends).toEqual([]);
    });

    it('sends a change made later, an edit and a delete of something already sent', async () => {
      const m = await add(f.storage, 100);
      await f.engine.run();
      await f.storage.updateMovement(m.id, {
        date: '2026-03-11',
        category: 'rent',
        amountCents: 5,
        note: null,
      });
      await f.engine.run();
      await f.storage.deleteMovement(m.id);
      await f.engine.run();

      const ops = f.transport.sends.map((s) => s.operations[0]);
      expect(ops.map((o) => o.op)).toEqual(['upsert', 'upsert', 'delete']);
      expect(ops[1]).toMatchObject({ date: '2026-03-11', category: 'rent', amountCents: 5 });
      expect(new Set(ops.map((o) => o.syncId)).size).toBe(1);
      expect(await f.storage.countOperations()).toEqual({ pending: 0, attention: 0 });
    });

    it('splits a large backlog into batches of at most 200, oldest first', async () => {
      for (let i = 1; i <= 450; i++) await add(f.storage, i);
      const result = await f.engine.run();
      expect(result).toEqual({ kind: 'done', sent: 450, rejected: 0 });
      expect(f.transport.sends.map((s) => s.operations.length)).toEqual([200, 200, 50]);
      const amounts = f.transport.sends.flatMap((s) =>
        s.operations.map((o) => (o.op === 'upsert' ? o.amountCents : 0)),
      );
      expect(amounts).toEqual(Array.from({ length: 450 }, (_, i) => i + 1));
    });

    it('checks the protocol version once while all goes well', async () => {
      await add(f.storage, 1);
      await f.engine.run();
      await add(f.storage, 2);
      await f.engine.run();
      expect(f.transport.infoCalls).toBe(1);
    });
  });

  describe('tags', () => {
    const tag = (cents: number, tags: string[]) =>
      f.storage.addMovement({
        date: '2026-03-10',
        category: 'dining',
        amountCents: cents,
        note: null,
        tags,
      });

    it('leaves the tags out for a server that does not list the feature', async () => {
      await tag(100, ['kids']);
      await f.engine.run();
      expect(f.transport.sends[0].operations[0]).not.toHaveProperty('tags');
    });

    it('sends the tags to a server that lists the feature', async () => {
      f.transport.infoReply = () => ({
        kind: 'ok',
        body: { version: 'v1', syncApi: 1, features: ['tags'] },
      });
      await tag(100, ['kids', 'holiday']);
      await f.engine.run();
      expect(f.transport.sends[0].operations[0]).toMatchObject({ tags: ['holiday', 'kids'] });
    });

    it('sends the tags again once an upgraded server lists the feature', async () => {
      await tag(100, ['kids']);
      await f.engine.run();
      expect(f.transport.sends[0].operations[0]).not.toHaveProperty('tags');
      expect(await f.storage.countOperations()).toEqual({ pending: 0, attention: 0 });

      // The server is updated; the app opens again and the next sync reads /info anew.
      f.transport.infoReply = () => ({
        kind: 'ok',
        body: { version: 'v2', syncApi: 1, features: ['tags'] },
      });
      await f.engine.configChanged();
      await add(f.storage, 50);
      await f.engine.run();

      const last = f.transport.sends[f.transport.sends.length - 1];
      // The new movement was queued first; the tagged one is queued again by reading /info.
      expect(last.operations.map((o) => (o as { tags?: string[] }).tags)).toEqual([[], ['kids']]);
    });
  });

  describe('refusals', () => {
    it('keeps a refused operation for attention and still acknowledges the rest', async () => {
      await add(f.storage, 1);
      await add(f.storage, 2);
      await add(f.storage, 3);
      f.transport.sendReply = (request) =>
        ok({
          results: request.operations.map((o, i) =>
            i === 1
              ? { syncId: o.syncId, status: 'rejected', reason: 'unknown category "dining"' }
              : { syncId: o.syncId, status: 'ok' },
          ),
        });
      const result = await f.engine.run();

      expect(result).toEqual({ kind: 'done', sent: 3, rejected: 1 });
      expect(await f.storage.countOperations()).toEqual({ pending: 0, attention: 1 });
      expect(await f.storage.listAttentionOperations()).toMatchObject([
        { movement: { amountCents: 2 }, reason: 'unknown category "dining"' },
      ]);
      expect(f.engine.status()).toMatchObject({ phase: 'idle', attention: 1 });
      // It is not sent again until the movement is edited.
      await f.engine.run();
      expect(f.transport.sends).toHaveLength(1);
    });
  });

  describe('failures', () => {
    it('keeps everything, schedules no retry, and says so', async () => {
      await add(f.storage, 1);
      f.transport.sendReply = () => ({ kind: 'network' });

      expect(await f.engine.run()).toEqual({ kind: 'failed', problem: { kind: 'network' } });
      expect(await f.storage.countOperations()).toEqual({ pending: 1, attention: 0 });
      expect(f.engine.status()).toMatchObject({
        phase: 'waiting',
        problem: { kind: 'network' },
        pending: 1,
      });
      expect(f.clock.waiting).toBe(0);
      await f.clock.advance(60 * 60_000);
      expect(f.transport.sends).toHaveLength(1);
    });

    it('recovers when asked again after the server is back', async () => {
      await add(f.storage, 1);
      f.transport.sendReply = () => ({ kind: 'timeout' });
      await f.engine.run();
      f.transport.sendReply = acceptAll;
      await f.engine.run();

      expect(f.engine.status()).toMatchObject({ phase: 'idle', pending: 0, problem: null });
      expect(f.clock.waiting).toBe(0);
    });

    it('does not touch the network when nothing is waiting', async () => {
      expect(await f.engine.run()).toEqual({ kind: 'skipped', why: 'nothing-to-send' });
      expect(await f.engine.run()).toEqual({ kind: 'skipped', why: 'nothing-to-send' });
      expect(f.transport.infoCalls).toBe(0);
      expect(f.transport.sends).toEqual([]);
    });

    it('sends the same operations again after a lost answer, and the server sees the same sync ids', async () => {
      await add(f.storage, 1);
      const seen: string[] = [];
      f.transport.sendReply = (request) => {
        seen.push(request.operations[0].syncId);
        // The first answer is lost on the way back.
        return seen.length === 1 ? { kind: 'network' } : acceptAll(request);
      };
      await f.engine.run();
      await f.engine.run();
      expect(seen).toHaveLength(2);
      expect(seen[0]).toBe(seen[1]);
      expect(await f.storage.countOperations()).toEqual({ pending: 0, attention: 0 });
    });

    it('treats a server error, a refused request and an unreadable answer as retryable', async () => {
      await add(f.storage, 1);
      for (const reply of [
        { kind: 'server-error', status: 500 } as SendResult,
        { kind: 'refused', status: 400 } as SendResult,
        ok({ results: [] }),
        ok('not json'),
      ]) {
        f.transport.sendReply = () => reply;
        const result = await f.engine.run();
        expect(result.kind).toBe('failed');
        expect(await f.storage.countOperations()).toEqual({ pending: 1, attention: 0 });
        expect(f.engine.status().phase).toBe('waiting');
      }
    });

    it('acknowledges nothing from an answer that does not match what was sent', async () => {
      await add(f.storage, 1);
      await add(f.storage, 2);
      f.transport.sendReply = (request) =>
        ok({
          results: [...request.operations]
            .reverse()
            .map((o) => ({ syncId: o.syncId, status: 'ok' })),
        });
      expect(await f.engine.run()).toMatchObject({ kind: 'failed' });
      expect(await f.storage.countOperations()).toEqual({ pending: 2, attention: 0 });
    });

    it('asks for the protocol version again after a failure', async () => {
      await add(f.storage, 1);
      f.transport.sendReply = () => ({ kind: 'network' });
      await f.engine.run();
      f.transport.sendReply = acceptAll;
      await f.engine.run();
      expect(f.transport.infoCalls).toBe(2);
    });

    it('waits when the version check itself fails, and sends nothing', async () => {
      await add(f.storage, 1);
      f.transport.infoReply = () => ({ kind: 'network' });
      expect(await f.engine.run()).toMatchObject({ kind: 'failed' });
      expect(f.transport.sends).toEqual([]);
      expect(f.engine.status().phase).toBe('waiting');
    });

    it('survives a storage failure without throwing', async () => {
      await add(f.storage, 1);
      const original = f.storage.listPendingOperations.bind(f.storage);
      f.storage.listPendingOperations = async () => {
        throw new Error('disk is full');
      };
      expect(await f.engine.run()).toMatchObject({
        kind: 'failed',
        problem: { kind: 'bad-answer', detail: 'disk is full' },
      });
      f.storage.listPendingOperations = original;
      await f.engine.run();
      expect(f.engine.status()).toMatchObject({ phase: 'idle', pending: 0 });
    });
  });

  describe('a revoked device or an incompatible server', () => {
    it('stops on a 401 and does not try again until the settings change', async () => {
      await add(f.storage, 1);
      f.transport.sendReply = () => ({ kind: 'unauthorized' });
      expect(await f.engine.run()).toEqual({
        kind: 'failed',
        problem: { kind: 'unauthorized' },
      });
      expect(f.engine.status()).toMatchObject({ phase: 'revoked', pending: 1 });
      expect(f.clock.waiting).toBe(0);

      expect(await f.engine.run()).toEqual({ kind: 'skipped', why: 'revoked' });
      expect(f.transport.sends).toHaveLength(1);

      // After enrolling again it works.
      f.transport.sendReply = acceptAll;
      await f.engine.configChanged();
      expect(await f.engine.run()).toMatchObject({ kind: 'done', sent: 1 });
      expect(f.engine.status().phase).toBe('idle');
    });

    it('does not send to a server that speaks another protocol version', async () => {
      await add(f.storage, 1);
      f.transport.infoReply = () => info(2);
      expect(await f.engine.run()).toEqual({
        kind: 'failed',
        problem: { kind: 'incompatible', serverSyncApi: 2 },
      });
      expect(f.transport.sends).toEqual([]);
      expect(f.engine.status().phase).toBe('incompatible');
      expect(await f.engine.run()).toEqual({ kind: 'skipped', why: 'incompatible' });
      expect(f.clock.waiting).toBe(0);
    });

    it('treats a server that does not report a version as incompatible', async () => {
      await add(f.storage, 1);
      f.transport.infoReply = () => ({ kind: 'ok', body: { version: 'v0.4.0' } });
      expect(await f.engine.run()).toMatchObject({
        kind: 'failed',
        problem: { kind: 'incompatible', serverSyncApi: null },
      });
    });
  });

  describe('settings', () => {
    it('does nothing before the phone is enrolled', async () => {
      const bare = await setup(false);
      await add(bare.storage, 1);
      expect(await bare.engine.run()).toEqual({ kind: 'skipped', why: 'not-configured' });
      expect(bare.transport.infoCalls).toBe(0);
      expect(bare.transport.sends).toEqual([]);
      expect(bare.engine.status()).toMatchObject({ phase: 'not-configured', pending: 1 });
    });

    it('restores the time of the last sync when it starts', async () => {
      await f.storage.setSetting(LAST_SYNC_KEY, '123456');
      await f.engine.start();
      expect(f.engine.status().lastSyncAt).toBe(123456);
    });

    it('reports the counts right away when it starts', async () => {
      await add(f.storage, 1);
      await f.engine.start();
      expect(f.engine.status()).toMatchObject({ pending: 1, phase: 'idle' });
    });
  });

  describe('one sync at a time', () => {
    it('runs one sync for two requests at once', async () => {
      await add(f.storage, 1);
      const [a, b] = await Promise.all([f.engine.run(), f.engine.run()]);
      expect(a).toEqual(b);
      expect(f.transport.sends).toHaveLength(1);
    });

    it('looks again for changes made while it was sending', async () => {
      await add(f.storage, 1);
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      f.transport.sendReply = async (request) => {
        await gate;
        return acceptAll(request);
      };
      const first = f.engine.run();
      await settle();
      await add(f.storage, 2);
      void f.engine.run();
      release();
      await first;
      await settle();
      await settle();

      expect(f.transport.sends.map((s) => s.operations.length)).toEqual([1, 1]);
      expect(await f.storage.countOperations()).toEqual({ pending: 0, attention: 0 });
    });

    it('does not lose an edit made while the older version was being sent', async () => {
      const m = await add(f.storage, 100);
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      f.transport.sendReply = async (request) => {
        await gate;
        return acceptAll(request);
      };
      const run = f.engine.run();
      await settle();
      await f.storage.updateMovement(m.id, {
        date: '2026-03-10',
        category: 'dining',
        amountCents: 999,
        note: null,
      });
      release();
      await run;
      await settle();
      await settle();

      const amounts = f.transport.sends.map((s) => {
        const op = s.operations[0];
        return op.op === 'upsert' ? op.amountCents : -1;
      });
      expect(amounts).toEqual([100, 999]);
      expect(await f.storage.countOperations()).toEqual({ pending: 0, attention: 0 });
    });

    it('still tells the server about a movement deleted while it was being sent', async () => {
      const m = await add(f.storage, 100);
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      f.transport.sendReply = async (request) => {
        await gate;
        return acceptAll(request);
      };
      const run = f.engine.run();
      await settle();
      await f.storage.deleteMovement(m.id);
      release();
      await run;
      await settle();
      await settle();

      expect(f.transport.sends.map((s) => s.operations[0].op)).toEqual(['upsert', 'delete']);
      expect(await f.storage.countOperations()).toEqual({ pending: 0, attention: 0 });
    });
  });

  describe('a request during a failing run', () => {
    it('does not turn into a retry', async () => {
      await add(f.storage, 1);
      f.transport.sendReply = () => ({ kind: 'network' });
      const first = f.engine.run();
      void f.engine.run();
      await first;
      await settle();
      expect(f.transport.sends).toHaveLength(1);
    });
  });

  describe('requests', () => {
    it('turns many requests into one sync a second later', async () => {
      await add(f.storage, 1);
      f.engine.request();
      f.engine.request();
      f.engine.request();
      expect(f.transport.sends).toHaveLength(0);
      await f.clock.advance(999);
      expect(f.transport.sends).toHaveLength(0);
      await f.clock.advance(1);
      expect(f.transport.sends).toHaveLength(1);

      // A later request starts a new wait.
      await add(f.storage, 2);
      f.engine.request();
      await f.clock.advance(1_000);
      expect(f.transport.sends).toHaveLength(2);
    });
  });

  describe('listeners', () => {
    it('reports the phases of a sync in order', async () => {
      await add(f.storage, 1);
      await f.engine.run();
      const phases = f.statuses.map((s) => s.phase);
      expect(phases[0]).toBe('syncing');
      expect(phases[phases.length - 1]).toBe('idle');
      expect(f.statuses.find((s) => s.phase === 'syncing')?.pending).toBe(1);
    });
  });
});
