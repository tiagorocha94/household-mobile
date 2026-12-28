// The messages of the sync protocol, as docs/design/sync.md and household-webapp's
// docs/modules/cashflow/sync.md describe them. Pure: it builds and reads
// messages and never sends anything.
import { detailKindRuns, toWireDetail, type WireDetail } from '../movement-detail.ts';
import type { FeatureName } from '../server-features.ts';
import type { PendingOperation } from '../storage/types.ts';

/** The sync protocol version this app speaks (`syncApi` in the server's /info). */
export const SUPPORTED_SYNC_API = 1;

/** The most operations the server accepts in one request. */
export const MAX_BATCH = 200;

type WireOperation =
  | {
      op: 'upsert';
      syncId: string;
      category: string;
      date: string;
      amountCents: number;
      description: string;
      detail?: WireDetail;
      tags?: string[];
    }
  | { op: 'delete'; syncId: string };

export interface SyncRequest {
  operations: WireOperation[];
}

/** An operation put in a request: what to acknowledge or refuse afterwards. */
export interface SentOperation {
  syncId: string;
  version: number;
}

/** What the server said about one sent operation. */
export type OperationOutcome =
  | { kind: 'ok'; syncId: string; version: number }
  | { kind: 'rejected'; syncId: string; version: number; reason: string };

/**
 * Turns the oldest pending operations, at most `max`, into one request. `features` are what the
 * server said it can do: tags are sent (an empty list too, which clears them) only to a server that
 * lists `tags`, because an older one ignores the field and still answers ok.
 */
export function buildBatch(
  pending: PendingOperation[],
  max: number = MAX_BATCH,
  features: readonly FeatureName[] = [],
): { request: SyncRequest; sent: SentOperation[] } {
  const chosen = pending.slice(0, max);
  const operations = chosen.map((p): WireOperation => {
    if (p.op === 'delete' || p.movement === null) return { op: 'delete', syncId: p.syncId };
    return {
      op: 'upsert',
      syncId: p.syncId,
      category: p.movement.category,
      date: p.movement.date,
      amountCents: p.movement.amountCents,
      description: p.movement.note ?? '',
      // A detail for a module the server does not run would be refused, so it is left out.
      ...(p.movement.detail && detailKindRuns(p.movement.detail.kind)
        ? { detail: toWireDetail(p.movement.detail) }
        : {}),
      ...(features.includes('tags') ? { tags: p.movement.tags ?? [] } : {}),
    };
  });
  return {
    request: { operations },
    sent: chosen.map((p) => ({ syncId: p.syncId, version: p.version })),
  };
}

export type ReadResult =
  { ok: true; outcomes: OperationOutcome[] } | { ok: false; problem: string };

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Reads the server's answer to a request. It must hold one result per sent
 * operation, in the same order. Anything else is not trusted: nothing is
 * acknowledged, so the operations are sent again.
 */
export function readResponse(body: unknown, sent: SentOperation[]): ReadResult {
  if (!isObject(body) || !Array.isArray(body.results)) {
    return { ok: false, problem: 'the answer has no results' };
  }
  if (body.results.length !== sent.length) {
    return {
      ok: false,
      problem: `the answer has ${body.results.length} results for ${sent.length} operations`,
    };
  }
  const outcomes: OperationOutcome[] = [];
  for (const [i, item] of body.results.entries()) {
    if (!isObject(item) || item.syncId !== sent[i].syncId) {
      return { ok: false, problem: `result ${i + 1} is not for the operation sent` };
    }
    const { syncId, version } = sent[i];
    if (item.status === 'ok') {
      outcomes.push({ kind: 'ok', syncId, version });
    } else if (item.status === 'rejected') {
      const reason =
        typeof item.reason === 'string' && item.reason !== '' ? item.reason : 'refused';
      outcomes.push({ kind: 'rejected', syncId, version, reason });
    } else {
      return { ok: false, problem: `result ${i + 1} has an unknown status` };
    }
  }
  return { ok: true, outcomes };
}

export type InfoCheck =
  | { ok: true }
  | { ok: false; reason: 'incompatible'; serverSyncApi: number }
  | { ok: false; reason: 'invalid' };

/**
 * Checks the server's `/info` answer: this app can only talk to a server that
 * speaks the same sync protocol version.
 */
export function checkInfo(body: unknown): InfoCheck {
  if (!isObject(body) || !Number.isInteger(body.syncApi)) return { ok: false, reason: 'invalid' };
  const serverSyncApi = body.syncApi as number;
  return serverSyncApi === SUPPORTED_SYNC_API
    ? { ok: true }
    : { ok: false, reason: 'incompatible', serverSyncApi };
}
