import { describe, expect, it } from 'vitest';
import { loadBudgetCache, readBudget, saveBudgetSnapshot } from './budget-load.ts';
import { MemoryStorage } from './storage/memory.ts';
import { clearSyncConfig } from './sync/config.ts';
import type { ReadResult } from './sync/responses.ts';
import type { ReadTransport } from './sync/transport.ts';

const config = { server: 'https://pc.ts.net', token: 'tok' };
const now = () => new Date('2026-11-08T12:00:00Z');

const body = (month: string) => ({
  month,
  incomeCents: 100,
  expenseCents: 40,
  netCents: 60,
  months: [month],
  byGroup: [],
});

function reading(answer: (path: string) => ReadResult) {
  const paths: string[] = [];
  const reader: ReadTransport = {
    async read(server, token, path) {
      expect(server).toBe(config.server);
      expect(token).toBe(config.token);
      paths.push(path);
      return answer(path);
    },
  };
  return { reader, paths };
}

describe('readBudget', () => {
  it('asks for the month and stamps the answer with when it was read', async () => {
    const { reader, paths } = reading(() => ({ kind: 'ok', body: body('2026-10') }));
    const result = await readBudget(reader, config, '2026-10', now);
    if (result.kind !== 'ok') throw new Error(result.kind);
    expect(paths).toEqual(['/api/v1/cashflow/budget/2026-10']);
    expect(result.snapshot.readAt).toBe('2026-11-08T12:00:00.000Z');
    expect(result.snapshot.budget.incomeCents).toBe(100);
  });

  it('gives the failure as it is', async () => {
    for (const failure of [
      { kind: 'unauthorized' },
      { kind: 'network' },
      { kind: 'server-error', status: 503 },
    ] as const) {
      const { reader } = reading(() => failure);
      expect(await readBudget(reader, config, '2026-10', now)).toEqual(failure);
    }
  });

  it('refuses an answer that is not understood or is for another month', async () => {
    const odd = reading(() => ({ kind: 'ok', body: { nope: true } }));
    expect(await readBudget(odd.reader, config, '2026-10', now)).toEqual({
      kind: 'bad-answer',
      detail: 'budget',
    });
    const other = reading(() => ({ kind: 'ok', body: body('2026-09') }));
    expect(await readBudget(other.reader, config, '2026-10', now)).toEqual({
      kind: 'bad-answer',
      detail: 'budget',
    });
  });
});

describe('the kept answers', () => {
  async function snapshotOf(month: string, at = '2026-11-08T12:00:00Z') {
    const { reader } = reading(() => ({ kind: 'ok', body: body(month) }));
    const result = await readBudget(reader, config, month, () => new Date(at));
    if (result.kind !== 'ok') throw new Error(result.kind);
    return result.snapshot;
  }

  it('are saved by month, read back, and forgotten with the server', async () => {
    const storage = new MemoryStorage();
    expect(await loadBudgetCache(storage)).toEqual({});
    await saveBudgetSnapshot(storage, await snapshotOf('2026-10'));
    await saveBudgetSnapshot(storage, await snapshotOf('2026-11'));
    const cache = await loadBudgetCache(storage);
    expect(Object.keys(cache).sort()).toEqual(['2026-10', '2026-11']);
    expect(cache['2026-11'].budget.month).toBe('2026-11');

    await clearSyncConfig(storage);
    expect(await loadBudgetCache(storage)).toEqual({});
  });

  it('replace the answer of the same month', async () => {
    const storage = new MemoryStorage();
    await saveBudgetSnapshot(storage, await snapshotOf('2026-10', '2026-11-01T10:00:00Z'));
    await saveBudgetSnapshot(storage, await snapshotOf('2026-10', '2026-11-02T10:00:00Z'));
    const cache = await loadBudgetCache(storage);
    expect(Object.keys(cache)).toEqual(['2026-10']);
    expect(cache['2026-10'].readAt).toBe('2026-11-02T10:00:00.000Z');
  });

  it('keep only the 24 most recently read months', async () => {
    const storage = new MemoryStorage();
    for (let i = 0; i < 26; i += 1) {
      const month = `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
      const at = new Date(Date.UTC(2026, 0, 1 + i)).toISOString();
      await saveBudgetSnapshot(storage, await snapshotOf(month, at));
    }
    const cache = await loadBudgetCache(storage);
    expect(Object.keys(cache)).toHaveLength(24);
    expect(cache['2024-01']).toBeUndefined();
    expect(cache['2026-02']).toBeDefined();
  });

  it('are ignored when they cannot be understood', async () => {
    const storage = new MemoryStorage();
    await storage.setSetting('budget.cache', 'not json');
    expect(await loadBudgetCache(storage)).toEqual({});
    await storage.setSetting('budget.cache', JSON.stringify({ x: { readAt: 'no', budget: {} } }));
    expect(await loadBudgetCache(storage)).toEqual({});
  });
});
