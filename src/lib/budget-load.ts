// Reads the household's budget by group for a month from the server and keeps the last answers
// on the phone, so the page can show something when there is no connection, and say when each
// was read. The answers are removed when the phone disconnects (clearSyncConfig).
import { parseBudget, parseStoredBudget } from './budget-parse.ts';
import type { Budget } from './budget.ts';
import type { CallFailure } from './sync/responses.ts';
import { BUDGET_CACHE_KEY, type SyncConfig } from './sync/config.ts';
import type { ReadTransport } from './sync/transport.ts';
import type { Storage } from './storage/types.ts';

/** One month's budget and when it was read. */
export interface BudgetSnapshot {
  /** When it was read, as an ISO time. */
  readAt: string;
  budget: Budget;
}

export type BudgetLoad = { kind: 'ok'; snapshot: BudgetSnapshot } | CallFailure;

/** The most months kept on the phone; the oldest reads go first. */
const KEEP_MONTHS = 24;

/** Reads the budget of `month` (YYYY-MM). */
export async function readBudget(
  reader: ReadTransport,
  config: SyncConfig,
  month: string,
  now: () => Date = () => new Date(),
): Promise<BudgetLoad> {
  const answer = await reader.read(
    config.server,
    config.token,
    `/api/v1/cashflow/budget/${encodeURIComponent(month)}`,
  );
  if (answer.kind !== 'ok') return answer;
  const budget = parseBudget(answer.body);
  if (!budget || budget.month !== month) return { kind: 'bad-answer', detail: 'budget' };
  return { kind: 'ok', snapshot: { readAt: now().toISOString(), budget } };
}

/** The kept answers by month. */
export type BudgetCache = Record<string, BudgetSnapshot>;

/** Keeps the snapshot as the last known state of its month. */
export async function saveBudgetSnapshot(
  storage: Storage,
  snapshot: BudgetSnapshot,
): Promise<void> {
  const cache = await loadBudgetCache(storage);
  cache[snapshot.budget.month] = snapshot;
  const newest = Object.values(cache)
    .sort((a, b) => Date.parse(b.readAt) - Date.parse(a.readAt))
    .slice(0, KEEP_MONTHS);
  const kept: BudgetCache = {};
  for (const s of newest) kept[s.budget.month] = s;
  await storage.setSetting(BUDGET_CACHE_KEY, JSON.stringify(kept));
}

/** The kept answers; empty when there are none or they cannot be understood. */
export async function loadBudgetCache(storage: Storage): Promise<BudgetCache> {
  const stored = await storage.getSetting(BUDGET_CACHE_KEY);
  if (!stored) return {};
  try {
    const value: unknown = JSON.parse(stored);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
    const cache: BudgetCache = {};
    for (const entry of Object.values(value)) {
      if (typeof entry !== 'object' || entry === null) continue;
      const { readAt, budget } = entry as { readAt?: unknown; budget?: unknown };
      const parsed = parseStoredBudget(budget);
      if (typeof readAt !== 'string' || Number.isNaN(Date.parse(readAt)) || !parsed) continue;
      cache[parsed.month] = { readAt, budget: parsed };
    }
    return cache;
  } catch {
    return {};
  }
}
