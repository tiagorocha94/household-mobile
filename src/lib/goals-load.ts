// Reads the household's goals from the server and keeps the last answer on the phone, so the
// screens can show something when there is no connection, and say when it was read.
import { groupGoals, type AccountData, type GoalMovement } from './goals.ts';
import {
  parseAccountData,
  parseAccountDetail,
  parseAccounts,
  parseGoalDetail,
  parseGoals,
  parseProjection,
} from './goals-parse.ts';
import type { CallFailure } from './sync/responses.ts';
import { GOALS_CACHE_KEY, type SyncConfig } from './sync/config.ts';
import type { ReadTransport } from './sync/transport.ts';
import type { Storage } from './storage/types.ts';
import { currentMonth } from './date.ts';

/** Everything read about the goals at one time. */
export interface GoalsSnapshot {
  /** When it was read, as an ISO time. */
  readAt: string;
  accounts: AccountData[];
}

export type GoalsLoad = { kind: 'ok'; snapshot: GoalsSnapshot } | CallFailure;

const BASE = '/api/v1/goals';

/**
 * Reads every account with its balance, goals and projection, and the movements of the goals
 * under way and the completed ones. All or nothing: the first call that fails is the answer, so the saved snapshot is
 * never half new and half old.
 */
export async function readGoals(
  reader: ReadTransport,
  config: SyncConfig,
  now: () => Date = () => new Date(),
): Promise<GoalsLoad> {
  const get = (path: string) => reader.read(config.server, config.token, `${BASE}${path}`);
  const bad = (what: string): CallFailure => ({ kind: 'bad-answer', detail: what });

  const list = await get('/accounts');
  if (list.kind !== 'ok') return list;
  const accounts = parseAccounts(list.body);
  if (!accounts) return bad('accounts');

  const month = currentMonth(now);
  const result: AccountData[] = [];
  for (const { id } of accounts) {
    const [detailAnswer, goalsAnswer, projectionAnswer] = await Promise.all([
      get(`/accounts/${id}`),
      get(`/accounts/${id}/goals`),
      get(`/accounts/${id}/projection`),
    ]);
    if (detailAnswer.kind !== 'ok') return detailAnswer;
    if (goalsAnswer.kind !== 'ok') return goalsAnswer;
    if (projectionAnswer.kind !== 'ok') return projectionAnswer;
    const detail = parseAccountDetail(detailAnswer.body);
    const goals = parseGoals(goalsAnswer.body);
    const projection = parseProjection(projectionAnswer.body);
    if (!detail) return bad('account');
    if (!goals) return bad('goals');
    if (!projection) return bad('projection');

    const movements: Record<number, GoalMovement[]> = {};
    const grouped = groupGoals(goals, month);
    for (const goal of [...grouped.active, ...grouped.completed]) {
      const answer = await get(`/${goal.id}`);
      if (answer.kind !== 'ok') return answer;
      const parsed = parseGoalDetail(answer.body);
      if (!parsed) return bad('goal');
      movements[goal.id] = parsed.movements;
    }
    result.push({ ...detail, goals, projection, movements });
  }
  return { kind: 'ok', snapshot: { readAt: now().toISOString(), accounts: result } };
}

/** Keeps the snapshot as the last known state of the goals. */
export async function saveGoalsCache(storage: Storage, snapshot: GoalsSnapshot): Promise<void> {
  await storage.setSetting(GOALS_CACHE_KEY, JSON.stringify(snapshot));
}

/** The kept snapshot, or null when there is none or it cannot be understood. */
export async function loadGoalsCache(storage: Storage): Promise<GoalsSnapshot | null> {
  const stored = await storage.getSetting(GOALS_CACHE_KEY);
  if (!stored) return null;
  try {
    const value: unknown = JSON.parse(stored);
    if (typeof value !== 'object' || value === null) return null;
    const { readAt, accounts } = value as { readAt?: unknown; accounts?: unknown };
    if (
      typeof readAt !== 'string' ||
      Number.isNaN(Date.parse(readAt)) ||
      !Array.isArray(accounts)
    ) {
      return null;
    }
    const parsed = accounts.map(parseAccountData);
    if (parsed.some((a) => a === null)) return null;
    return { readAt, accounts: parsed as AccountData[] };
  } catch {
    return null;
  }
}
