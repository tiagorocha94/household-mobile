import { describe, expect, it } from 'vitest';
import { loadGoalsCache, readGoals, saveGoalsCache } from './goals-load.ts';
import { MemoryStorage } from './storage/memory.ts';
import { clearSyncConfig } from './sync/config.ts';
import type { ReadResult } from './sync/responses.ts';
import type { ReadTransport } from './sync/transport.ts';

const config = { server: 'https://pc.ts.net', token: 'tok' };
const now = () => new Date('2026-11-08T12:00:00Z');

const account = { id: 1, name: 'Household', monthlyDepositCents: 100000 };
const balance = {
  depositsCents: 9,
  allocatedCents: 8,
  expensesCents: 1,
  releasedCents: 0,
  coveredCents: 0,
  balanceCents: 7,
  unallocatedCents: 3,
};
const goal = (id: number, over: object = {}) => ({
  id,
  accountId: 1,
  name: `G${id}`,
  targetCents: 1000,
  startMonth: '2026-01',
  endMonth: '2026-12',
  status: 'active',
  totalMonths: 12,
  elapsedMonths: 11,
  monthlyAllocationCents: 100,
  allocatedCents: 500,
  expensesCents: 0,
  balanceCents: 500,
  closingBalanceCents: null,
  progressPct: 50,
  ...over,
});
const month = {
  month: '2026-11',
  depositsCents: 1,
  allocationsCents: 1,
  expensesCents: 0,
  releasedCents: 0,
  coveredCents: 0,
  balanceCents: 5,
  unallocatedCents: 2,
  isProjection: false,
};
const movement = {
  id: 1,
  type: 'allocation',
  amountCents: 100,
  month: '2026-01',
  goalInflow: true,
};

function answers(overrides: Record<string, ReadResult> = {}) {
  const table: Record<string, ReadResult> = {
    '/api/v1/goals/accounts': { kind: 'ok', body: [account] },
    '/api/v1/goals/accounts/1': { kind: 'ok', body: { account, balance } },
    '/api/v1/goals/accounts/1/goals': {
      kind: 'ok',
      body: [
        goal(5),
        goal(6, { startMonth: '2027-01', endMonth: '2027-06' }),
        goal(7, { status: 'completed' }),
      ],
    },
    '/api/v1/goals/accounts/1/projection': {
      kind: 'ok',
      body: { monthlyDepositCents: 1, months: [month] },
    },
    '/api/v1/goals/5': { kind: 'ok', body: { goal: goal(5), movements: [movement] } },
    '/api/v1/goals/7': {
      kind: 'ok',
      body: { goal: goal(7, { status: 'completed' }), movements: [movement] },
    },
    ...overrides,
  };
  const paths: string[] = [];
  const reader: ReadTransport = {
    async read(server, token, path) {
      expect(server).toBe(config.server);
      expect(token).toBe(config.token);
      paths.push(path);
      return table[path] ?? { kind: 'refused', status: 404 };
    },
  };
  return { reader, paths };
}

describe('readGoals', () => {
  it('reads each account and the movements of the goals under way and the completed ones', async () => {
    const { reader, paths } = answers();
    const result = await readGoals(reader, config, now);
    if (result.kind !== 'ok') throw new Error(result.kind);
    expect(result.snapshot.readAt).toBe('2026-11-08T12:00:00.000Z');
    const [data] = result.snapshot.accounts;
    expect(data.account).toEqual(account);
    expect(data.balance).toEqual(balance);
    expect(data.goals.map((g) => g.id)).toEqual([5, 6, 7]);
    expect(data.projection).toEqual([month]);
    expect(Object.keys(data.movements ?? {}).sort()).toEqual(['5', '7']);
    // The planned goal has nothing to show yet, so it was not asked for.
    expect(paths).not.toContain('/api/v1/goals/6');
  });

  it('gives the first failure and nothing else', async () => {
    const down = answers({
      '/api/v1/goals/accounts/1/projection': { kind: 'server-error', status: 503 },
    });
    expect(await readGoals(down.reader, config, now)).toEqual({
      kind: 'server-error',
      status: 503,
    });
    const denied = answers({ '/api/v1/goals/accounts': { kind: 'unauthorized' } });
    expect(await readGoals(denied.reader, config, now)).toEqual({ kind: 'unauthorized' });
    const offline = answers({ '/api/v1/goals/5': { kind: 'network' } });
    expect(await readGoals(offline.reader, config, now)).toEqual({ kind: 'network' });
  });

  it('refuses an answer that does not look right', async () => {
    const odd = answers({ '/api/v1/goals/accounts/1/goals': { kind: 'ok', body: [{ id: 1 }] } });
    expect(await readGoals(odd.reader, config, now)).toEqual({
      kind: 'bad-answer',
      detail: 'goals',
    });
  });
});

describe('the kept snapshot', () => {
  it('is saved, read back, and forgotten with the server', async () => {
    const storage = new MemoryStorage();
    const { reader } = answers();
    const result = await readGoals(reader, config, now);
    if (result.kind !== 'ok') throw new Error(result.kind);
    expect(await loadGoalsCache(storage)).toBeNull();
    await saveGoalsCache(storage, result.snapshot);
    expect(await loadGoalsCache(storage)).toEqual(result.snapshot);
    await clearSyncConfig(storage);
    expect(await loadGoalsCache(storage)).toBeNull();
  });

  it('is ignored when what was stored cannot be understood', async () => {
    const storage = new MemoryStorage();
    for (const stored of [
      'not json',
      '[]',
      '{"readAt":"x","accounts":[]}',
      '{"readAt":"2026-11-08T12:00:00Z","accounts":[{"a":1}]}',
    ]) {
      await storage.setSetting('goals.cache', stored);
      expect(await loadGoalsCache(storage)).toBeNull();
    }
  });
});
