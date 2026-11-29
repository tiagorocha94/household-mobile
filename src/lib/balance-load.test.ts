import { describe, expect, it } from 'vitest';
import { loadBalanceSnapshot, readBalance, saveBalanceSnapshot } from './balance-load.ts';
import { MemoryStorage } from './storage/memory.ts';
import { clearSyncConfig } from './sync/config.ts';
import type { ReadResult } from './sync/responses.ts';
import type { ReadTransport } from './sync/transport.ts';

const config = { server: 'https://pc.ts.net', token: 'tok' };
const now = () => new Date('2026-11-16T09:40:00Z');

function reading(answer: ReadResult) {
  const paths: string[] = [];
  const reader: ReadTransport = {
    async read(server, token, path) {
      expect(server).toBe(config.server);
      expect(token).toBe(config.token);
      paths.push(path);
      return answer;
    },
  };
  return { reader, paths };
}

describe('readBalance', () => {
  it('asks for the month and stamps the answer with when it was read', async () => {
    const { reader, paths } = reading({
      kind: 'ok',
      body: { month: '2026-11', balanceCents: 184210 },
    });
    expect(await readBalance(reader, config, '2026-11', now)).toEqual({
      kind: 'ok',
      snapshot: { readAt: '2026-11-16T09:40:00.000Z', month: '2026-11', balanceCents: 184210 },
    });
    expect(paths).toEqual(['/api/v1/cashflow/balance/2026-11']);
  });

  it('keeps a negative balance and a missing one (null)', async () => {
    const negative = reading({ kind: 'ok', body: { month: '2026-11', balanceCents: -12050 } });
    const none = reading({ kind: 'ok', body: { month: '2026-11', balanceCents: null } });
    const a = await readBalance(negative.reader, config, '2026-11', now);
    const b = await readBalance(none.reader, config, '2026-11', now);
    expect(a.kind === 'ok' && a.snapshot.balanceCents).toBe(-12050);
    expect(b.kind === 'ok' && b.snapshot.balanceCents).toBeNull();
  });

  it('gives the failure as it is', async () => {
    for (const failure of [
      { kind: 'unauthorized' },
      { kind: 'network' },
      { kind: 'server-error', status: 503 },
    ] as const) {
      expect(await readBalance(reading(failure).reader, config, '2026-11', now)).toEqual(failure);
    }
  });

  it('refuses an answer that is not understood or is for another month', async () => {
    for (const body of [
      { nope: true },
      { month: '2026-11', balanceCents: 1.5 },
      { month: '2026-11', balanceCents: '12' },
      { month: '2026-11' },
      { month: '2026-10', balanceCents: 100 },
      null,
    ]) {
      expect(
        await readBalance(reading({ kind: 'ok', body }).reader, config, '2026-11', now),
      ).toEqual({ kind: 'bad-answer', detail: 'balance' });
    }
  });
});

describe('the kept answer', () => {
  it('is saved, read back, replaced, and forgotten with the server', async () => {
    const storage = new MemoryStorage();
    expect(await loadBalanceSnapshot(storage)).toBeNull();
    const first = { readAt: '2026-11-15T10:00:00.000Z', month: '2026-11', balanceCents: 100 };
    const second = { readAt: '2026-11-16T10:00:00.000Z', month: '2026-11', balanceCents: null };
    await saveBalanceSnapshot(storage, first);
    expect(await loadBalanceSnapshot(storage)).toEqual(first);
    await saveBalanceSnapshot(storage, second);
    expect(await loadBalanceSnapshot(storage)).toEqual(second);

    await clearSyncConfig(storage);
    expect(await loadBalanceSnapshot(storage)).toBeNull();
  });

  it('is ignored when it cannot be understood', async () => {
    const storage = new MemoryStorage();
    for (const stored of [
      'nope',
      '[]',
      '{"readAt":"x","month":"2026-11","balanceCents":1}',
      '{"readAt":"2026-11-16T10:00:00Z","month":"2026-13","balanceCents":1}',
      '{"readAt":"2026-11-16T10:00:00Z","month":"2026-11","balanceCents":"1"}',
    ]) {
      await storage.setSetting('balance.cache', stored);
      expect(await loadBalanceSnapshot(storage)).toBeNull();
    }
  });
});
