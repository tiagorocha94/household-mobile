import { afterEach, describe, expect, it } from 'vitest';
import { setServerModules } from '../server-modules.ts';
import type { PendingOperation } from '../storage/types.ts';
import { buildBatch, checkInfo, MAX_BATCH, readResponse, SUPPORTED_SYNC_API } from './protocol.ts';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const upsert = (n: number, over: Partial<PendingOperation> = {}): PendingOperation => ({
  syncId: id(n),
  op: 'upsert',
  version: 1,
  status: 'pending',
  reason: null,
  movement: { date: '2026-03-05', category: 'groceries', amountCents: 4000, note: 'weekly' },
  ...over,
});

const del = (n: number, version = 1): PendingOperation => ({
  syncId: id(n),
  op: 'delete',
  version,
  status: 'pending',
  reason: null,
  movement: null,
});

describe('buildBatch and the modules of the server', () => {
  afterEach(() => setServerModules(null));

  const withDetail = upsert(1, {
    movement: {
      date: '2026-03-05',
      category: 'Savings',
      amountCents: 4000,
      note: null,
      detail: { kind: 'savings', accountId: 3, valueCents: null },
    },
  });

  it('sends the detail while the server runs the module', () => {
    setServerModules(['cashflow', 'savings']);
    expect(buildBatch([withDetail]).request.operations[0]).toMatchObject({
      detail: { savings: { accountId: 3 } },
    });
  });

  it('leaves the detail out when the server does not run the module, so it is not refused', () => {
    setServerModules(['cashflow']);
    const [operation] = buildBatch([withDetail]).request.operations;
    expect(operation).toMatchObject({ op: 'upsert', category: 'Savings' });
    expect(operation).not.toHaveProperty('detail');
  });
});

describe('buildBatch and the features of the server', () => {
  const tagged = upsert(1, {
    movement: {
      date: '2026-03-05',
      category: 'dining',
      amountCents: 900,
      note: null,
      tags: ['kids'],
    },
  });
  const untagged = upsert(2);

  it('sends the tags to a server that lists the tags feature', () => {
    const operations = buildBatch([tagged], undefined, ['tags']).request.operations;
    expect(operations[0]).toMatchObject({ tags: ['kids'] });
  });

  it('sends an empty list for a movement without tags, so removing the last tag is saved', () => {
    const operations = buildBatch([untagged], undefined, ['tags']).request.operations;
    expect(operations[0]).toMatchObject({ tags: [] });
  });

  it('leaves tags out when the server does not list the feature, as an older one would ignore them', () => {
    for (const features of [undefined, []] as const) {
      const [operation] = buildBatch([tagged], undefined, features).request.operations;
      expect(operation).not.toHaveProperty('tags');
    }
  });

  it('never puts tags on a delete', () => {
    const [operation] = buildBatch([del(3, 1)], undefined, ['tags']).request.operations;
    expect(operation).toEqual({ op: 'delete', syncId: expect.any(String) });
  });
});

describe('buildBatch', () => {
  it('writes upserts and deletes the way the server reads them', () => {
    const { request, sent } = buildBatch([upsert(1, { version: 3 }), del(2, 2)]);
    expect(request).toEqual({
      operations: [
        {
          op: 'upsert',
          syncId: id(1),
          category: 'groceries',
          date: '2026-03-05',
          amountCents: 4000,
          description: 'weekly',
        },
        { op: 'delete', syncId: id(2) },
      ],
    });
    expect(sent).toEqual([
      { syncId: id(1), version: 3 },
      { syncId: id(2), version: 2 },
    ]);
  });

  it('adds where the money went when there is a detail, and nothing when there is none', () => {
    const detail = {
      kind: 'investments' as const,
      accountId: 2,
      lines: [{ instrumentId: 5, amountCents: 3000, valueCents: null }],
    };
    const movement = {
      date: '2026-03-05',
      category: 'Investments',
      amountCents: 4000,
      note: null,
    };
    const { request } = buildBatch([
      upsert(1, { movement: { ...movement, detail } }),
      upsert(2, { movement: { ...movement, detail: null } }),
      upsert(3, { movement }),
    ]);
    expect(request.operations[0]).toMatchObject({
      detail: { investments: { entityId: 2, lines: [{ instrumentId: 5, amountCents: 3000 }] } },
    });
    expect(request.operations[1]).not.toHaveProperty('detail');
    expect(request.operations[2]).not.toHaveProperty('detail');
  });

  it('sends an empty note as an empty description', () => {
    const { request } = buildBatch([
      upsert(1, { movement: { date: '2026-03-05', category: 'rent', amountCents: 1, note: null } }),
    ]);
    expect(request.operations[0]).toMatchObject({ description: '' });
  });

  it('keeps the order and takes at most the batch limit', () => {
    const many = Array.from({ length: MAX_BATCH + 5 }, (_, i) => upsert(i + 1));
    const { request, sent } = buildBatch(many);
    expect(request.operations).toHaveLength(MAX_BATCH);
    expect(sent[0].syncId).toBe(id(1));
    expect(sent[MAX_BATCH - 1].syncId).toBe(id(MAX_BATCH));
    expect(buildBatch(many, 3).sent).toHaveLength(3);
  });

  it('builds an empty request from nothing', () => {
    expect(buildBatch([])).toEqual({ request: { operations: [] }, sent: [] });
  });

  it('never sends a person or any field the server does not know', () => {
    const { request } = buildBatch([upsert(1)]);
    expect(Object.keys(request.operations[0]).sort()).toEqual([
      'amountCents',
      'category',
      'date',
      'description',
      'op',
      'syncId',
    ]);
  });
});

describe('readResponse', () => {
  const sent = [
    { syncId: id(1), version: 2 },
    { syncId: id(2), version: 1 },
  ];

  it('pairs each result with the operation sent, by position', () => {
    expect(
      readResponse(
        {
          results: [
            { syncId: id(1), status: 'ok' },
            { syncId: id(2), status: 'rejected', reason: 'unknown category "x"' },
          ],
        },
        sent,
      ),
    ).toEqual({
      ok: true,
      outcomes: [
        { kind: 'ok', syncId: id(1), version: 2 },
        { kind: 'rejected', syncId: id(2), version: 1, reason: 'unknown category "x"' },
      ],
    });
  });

  it('gives a refusal without a reason a plain one', () => {
    const r = readResponse({ results: [{ syncId: id(1), status: 'rejected' }] }, [sent[0]]);
    expect(r).toMatchObject({ ok: true, outcomes: [{ kind: 'rejected', reason: 'refused' }] });
  });

  it('accepts an empty answer to an empty request', () => {
    expect(readResponse({ results: [] }, [])).toEqual({ ok: true, outcomes: [] });
  });

  it('trusts nothing it cannot match to what was sent', () => {
    const bad: unknown[] = [
      null,
      'ok',
      [],
      {},
      { results: 'x' },
      { results: [{ syncId: id(1), status: 'ok' }] },
      {
        results: [
          { syncId: id(2), status: 'ok' },
          { syncId: id(1), status: 'ok' },
        ],
      },
      {
        results: [
          { syncId: id(1), status: 'ok' },
          { syncId: id(2), status: 'maybe' },
        ],
      },
      { results: [null, null] },
    ];
    for (const body of bad) {
      expect(readResponse(body, sent), JSON.stringify(body)).toMatchObject({ ok: false });
    }
  });
});

describe('checkInfo', () => {
  it('accepts the protocol version this app speaks', () => {
    expect(checkInfo({ version: 'v0.5.0', syncApi: SUPPORTED_SYNC_API })).toEqual({ ok: true });
  });

  it('refuses another version, saying which', () => {
    expect(checkInfo({ version: 'v9', syncApi: SUPPORTED_SYNC_API + 1 })).toEqual({
      ok: false,
      reason: 'incompatible',
      serverSyncApi: SUPPORTED_SYNC_API + 1,
    });
  });

  it('treats a server without a version as invalid: it may predate the sync', () => {
    for (const body of [{ version: 'v0.4.0' }, { syncApi: '1' }, { syncApi: 1.5 }, null, 'x']) {
      expect(checkInfo(body), JSON.stringify(body)).toEqual({ ok: false, reason: 'invalid' });
    }
  });
});
