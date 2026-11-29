// Reads the person's own account balance from the server and keeps the last answer on the phone,
// so the top bar can show something when there is no connection, and say how old it is. The
// answer is removed when the phone disconnects (clearSyncConfig).
import type { CallFailure } from './sync/responses.ts';
import { BALANCE_CACHE_KEY, type SyncConfig } from './sync/config.ts';
import type { ReadTransport } from './sync/transport.ts';
import type { Storage } from './storage/types.ts';

/** What the person had in the bank at the end of a month, and when it was read. */
export interface BalanceSnapshot {
  /** When it was read, as an ISO time. */
  readAt: string;
  /** The month asked for (YYYY-MM). */
  month: string;
  /** The balance in cents (negative when overdrawn); null when none was typed for the person. */
  balanceCents: number | null;
}

export type BalanceLoad = { kind: 'ok'; snapshot: BalanceSnapshot } | CallFailure;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The balance of an answer or of a kept snapshot's fields; undefined when it does not look right. */
function parseBalance(month: unknown, cents: unknown): number | null | undefined {
  if (typeof month !== 'string' || !MONTH.test(month)) return undefined;
  if (cents === null) return null;
  return typeof cents === 'number' && Number.isInteger(cents) ? cents : undefined;
}

/** Reads the person's own balance at the end of `month` (YYYY-MM). */
export async function readBalance(
  reader: ReadTransport,
  config: SyncConfig,
  month: string,
  now: () => Date = () => new Date(),
): Promise<BalanceLoad> {
  const answer = await reader.read(
    config.server,
    config.token,
    `/api/v1/cashflow/balance/${encodeURIComponent(month)}`,
  );
  if (answer.kind !== 'ok') return answer;
  const body = answer.body;
  const balanceCents = isObj(body) ? parseBalance(body.month, body.balanceCents) : undefined;
  if (!isObj(body) || body.month !== month || balanceCents === undefined) {
    return { kind: 'bad-answer', detail: 'balance' };
  }
  return { kind: 'ok', snapshot: { readAt: now().toISOString(), month, balanceCents } };
}

/** Keeps the snapshot as the last known balance, replacing the one before. */
export async function saveBalanceSnapshot(
  storage: Storage,
  snapshot: BalanceSnapshot,
): Promise<void> {
  await storage.setSetting(BALANCE_CACHE_KEY, JSON.stringify(snapshot));
}

/** The kept answer; null when there is none or it cannot be understood. */
export async function loadBalanceSnapshot(storage: Storage): Promise<BalanceSnapshot | null> {
  const stored = await storage.getSetting(BALANCE_CACHE_KEY);
  if (!stored) return null;
  try {
    const value: unknown = JSON.parse(stored);
    if (!isObj(value)) return null;
    const balanceCents = parseBalance(value.month, value.balanceCents);
    if (
      typeof value.readAt !== 'string' ||
      Number.isNaN(Date.parse(value.readAt)) ||
      balanceCents === undefined
    ) {
      return null;
    }
    return { readAt: value.readAt, month: value.month as string, balanceCents };
  } catch {
    return null;
  }
}
