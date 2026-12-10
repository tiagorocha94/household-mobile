import { afterEach, describe, expect, it } from 'vitest';
import { setServerModules } from './server-modules.ts';
import {
  loadAccountsCache,
  readAccounts,
  refreshAccountsCache,
  saveAccountsCache,
} from './accounts-load.ts';
import { MemoryStorage } from './storage/memory.ts';
import { clearSyncConfig, saveSyncConfig } from './sync/config.ts';
import type { ReadResult } from './sync/responses.ts';
import type { ReadTransport } from './sync/transport.ts';

const config = { server: 'https://pc.ts.net', token: 'tok' };
const now = () => new Date('2026-11-08T12:00:00Z');

const savings = {
  id: 1,
  name: 'Rainy day',
  owner: 'alice',
  targetCents: null,
  progressPct: 0,
  balanceCents: 5000,
  lastSnapshotMonth: '2026-10',
};
const goalAccount = { id: 2, name: 'Household goals', owner: null, monthlyDepositCents: 20000 };
const entity = (id: number, user: string | null) => ({
  id,
  name: `Account ${id}`,
  kind: 'broker',
  user,
  currentValueCents: 100,
});
const instrument = {
  id: 7,
  name: 'World ETF',
  type: 'etf',
  allocatedCents: 90,
  currentValueCents: 100,
  lastSnapshotMonth: null,
};
const credit = {
  id: 3,
  name: 'Car',
  status: 'active',
  expectedDay: 5,
  outstandingPrincipalCents: 90000,
  progressPct: 10,
  lastPaymentMonth: '2026-10',
  totalPaidCents: 12000,
};
const policy = {
  id: 4,
  name: 'Car cover',
  kind: 'car',
  insurer: 'Insurer',
  policyNumber: 'C-1',
  startMonth: '2026-01',
  endMonth: null,
  credit: 'Car',
  status: 'active',
  notes: '',
  paymentCount: 2,
  totalPaidCents: 7600,
  lastPaymentMonth: '2026-10',
};
const due = {
  id: 3,
  name: 'Car',
  month: '2026-11',
  expectedDay: 5,
  principalCents: 25000,
  interestCents: 1000,
  totalCents: 26000,
};

function answers(overrides: Record<string, ReadResult> = {}) {
  const table: Record<string, ReadResult> = {
    '/api/v1/savings/accounts': { kind: 'ok', body: [savings] },
    '/api/v1/goals/accounts': { kind: 'ok', body: [goalAccount] },
    '/api/v1/investments/entities': { kind: 'ok', body: [entity(2, 'alice'), entity(4, null)] },
    '/api/v1/investments/entities/2/instruments': { kind: 'ok', body: [instrument] },
    '/api/v1/investments/entities/4/instruments': { kind: 'ok', body: [] },
    '/api/v1/credits': { kind: 'ok', body: [credit] },
    '/api/v1/credits/due': { kind: 'ok', body: [due] },
    '/api/v1/insurance': { kind: 'ok', body: [policy] },
    ...overrides,
  };
  const reader: ReadTransport = {
    async read(server, token, path) {
      expect(server).toBe(config.server);
      expect(token).toBe(config.token);
      return table[path] ?? { kind: 'refused', status: 404 };
    },
  };
  return reader;
}

describe('readAccounts', () => {
  it('reads savings, investment accounts with instruments, credits and the credits due', async () => {
    const result = await readAccounts(answers(), config, now);
    if (result.kind !== 'ok') throw new Error(result.kind);
    const { snapshot } = result;
    expect(snapshot.readAt).toBe('2026-11-08T12:00:00.000Z');
    expect(snapshot.savings).toEqual([savings]);
    expect(snapshot.goals).toEqual([{ id: 2, name: 'Household goals', owner: null }]);
    expect(snapshot.investments.map((a) => [a.id, a.owner, a.instruments.length])).toEqual([
      [2, 'alice', 1],
      [4, null, 0],
    ]);
    expect(snapshot.credits).toEqual([credit]);
    expect(snapshot.due).toEqual([
      {
        id: 3,
        name: 'Car',
        month: '2026-11',
        expectedDay: 5,
        principalCents: 25000,
        interestCents: 1000,
      },
    ]);
    expect(snapshot.insurance).toEqual([
      {
        id: 4,
        name: 'Car cover',
        kind: 'car',
        insurer: 'Insurer',
        startMonth: '2026-01',
        endMonth: null,
        credit: 'Car',
        status: 'active',
        totalPaidCents: 7600,
        lastPaymentMonth: '2026-10',
      },
    ]);
  });

  it('has no policies when the server has no insurance page', async () => {
    const old = answers({ '/api/v1/insurance': { kind: 'refused', status: 404 } });
    const result = await readAccounts(old, config, now);
    if (result.kind !== 'ok') throw new Error(result.kind);
    expect(result.snapshot.insurance).toEqual([]);
    expect(result.snapshot.credits).toEqual([credit]);
  });

  it("takes a goal account of a server that does not say the owner as the household's", async () => {
    const reader = answers({
      '/api/v1/goals/accounts': {
        kind: 'ok',
        body: [{ id: 2, name: 'Old', monthlyDepositCents: 0 }],
      },
    });
    const result = await readAccounts(reader, config, now);
    if (result.kind !== 'ok') throw new Error(result.kind);
    expect(result.snapshot.goals).toEqual([{ id: 2, name: 'Old', owner: null }]);
  });

  it('gives the first failure and nothing else', async () => {
    const down = answers({ '/api/v1/credits': { kind: 'server-error', status: 503 } });
    expect(await readAccounts(down, config, now)).toEqual({ kind: 'server-error', status: 503 });
    const denied = answers({ '/api/v1/savings/accounts': { kind: 'unauthorized' } });
    expect(await readAccounts(denied, config, now)).toEqual({ kind: 'unauthorized' });
    const offline = answers({ '/api/v1/investments/entities/4/instruments': { kind: 'network' } });
    expect(await readAccounts(offline, config, now)).toEqual({ kind: 'network' });
  });

  it('refuses an answer that does not look right', async () => {
    const odd = answers({ '/api/v1/credits/due': { kind: 'ok', body: [{ id: 1 }] } });
    expect(await readAccounts(odd, config, now)).toEqual({
      kind: 'bad-answer',
      detail: 'credits due',
    });
    const noOwner = answers({
      '/api/v1/savings/accounts': { kind: 'ok', body: [{ ...savings, owner: 5 }] },
    });
    expect(await readAccounts(noOwner, config, now)).toEqual({
      kind: 'bad-answer',
      detail: 'savings',
    });
    const oddKind = answers({
      '/api/v1/insurance': { kind: 'ok', body: [{ ...policy, kind: 'pet' }] },
    });
    expect(await readAccounts(oddKind, config, now)).toEqual({
      kind: 'bad-answer',
      detail: 'insurance',
    });
    const down = answers({ '/api/v1/insurance': { kind: 'server-error', status: 500 } });
    expect(await readAccounts(down, config, now)).toEqual({ kind: 'server-error', status: 500 });
  });
});

describe('the kept snapshot', () => {
  it('is saved, read back, and forgotten with the server', async () => {
    const storage = new MemoryStorage();
    const result = await readAccounts(answers(), config, now);
    if (result.kind !== 'ok') throw new Error(result.kind);
    expect(await loadAccountsCache(storage)).toBeNull();
    await saveAccountsCache(storage, result.snapshot);
    expect(await loadAccountsCache(storage)).toEqual(result.snapshot);
    await clearSyncConfig(storage);
    expect(await loadAccountsCache(storage)).toBeNull();
  });

  it('is ignored when what was stored cannot be understood', async () => {
    const storage = new MemoryStorage();
    await storage.setSetting('accounts.cache', 'not json');
    expect(await loadAccountsCache(storage)).toBeNull();
    await storage.setSetting('accounts.cache', JSON.stringify({ readAt: 'nope', savings: [] }));
    expect(await loadAccountsCache(storage)).toBeNull();
  });

  it('reads a snapshot kept before goal accounts were read, with none', async () => {
    const storage = new MemoryStorage();
    const result = await readAccounts(answers(), config, now);
    if (result.kind !== 'ok') throw new Error(result.kind);
    const { goals: _goals, ...old } = result.snapshot;
    await storage.setSetting('accounts.cache', JSON.stringify(old));
    expect(await loadAccountsCache(storage)).toEqual({ ...old, goals: [] });
  });

  it('reads a snapshot kept before insurance policies were read, with none', async () => {
    const storage = new MemoryStorage();
    const result = await readAccounts(answers(), config, now);
    if (result.kind !== 'ok') throw new Error(result.kind);
    const { insurance: _insurance, ...old } = result.snapshot;
    await storage.setSetting('accounts.cache', JSON.stringify(old));
    expect(await loadAccountsCache(storage)).toEqual({ ...old, insurance: [] });
  });
});

describe('refreshAccountsCache', () => {
  it('reads and keeps the accounts, and does nothing when the phone is not connected', async () => {
    const storage = new MemoryStorage();
    expect(await refreshAccountsCache(storage, answers())).toBeNull();
    await saveSyncConfig(storage, config);
    const fresh = await refreshAccountsCache(storage, answers());
    expect(fresh?.due).toHaveLength(1);
    expect(await loadAccountsCache(storage)).toEqual(fresh);
  });

  it('keeps what was known when the server does not answer', async () => {
    const storage = new MemoryStorage();
    await saveSyncConfig(storage, config);
    const first = await refreshAccountsCache(storage, answers());
    const down = answers({ '/api/v1/credits': { kind: 'refused', status: 503 } });
    expect(await refreshAccountsCache(storage, down)).toBeNull();
    expect(await loadAccountsCache(storage)).toEqual(first);
  });
});

describe('readAccounts and the modules of the server', () => {
  afterEach(() => setServerModules(null));

  it('reads only for the modules that run, and leaves the rest empty', async () => {
    setServerModules(['cashflow', 'savings']);
    const asked: string[] = [];
    const reader: ReadTransport = {
      read: async (_server, _token, path) => {
        asked.push(path);
        return { kind: 'ok', body: path.endsWith('/savings/accounts') ? [savings] : [] };
      },
    };
    const result = await readAccounts(reader, config, now);
    expect(asked).toEqual(['/api/v1/savings/accounts']);
    expect(result).toMatchObject({
      kind: 'ok',
      snapshot: { investments: [], credits: [], due: [], insurance: [] },
    });
    if (result.kind === 'ok') expect(result.snapshot.savings).toHaveLength(1);
  });
});
