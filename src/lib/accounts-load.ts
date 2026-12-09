// Reads the household's savings accounts, investment accounts, credits and insurance policies from
// the server and
// keeps the last answer on the phone, so the pickers and the pages can show something when there
// is no connection, and say when it was read.
import type {
  AccountsSnapshot,
  Credit,
  DueCredit,
  GoalAccount,
  InsurancePolicy,
  InvestmentAccount,
  SavingsAccount,
} from './accounts.ts';
import {
  parseAccountsSnapshot,
  parseCredits,
  parseDueCredits,
  parseGoalAccounts,
  parseInstruments,
  parseInsurancePolicies,
  parseInvestmentAccounts,
  parseSavingsAccounts,
} from './accounts-parse.ts';
import { moduleRuns } from './server-modules.ts';
import type { CallFailure } from './sync/responses.ts';
import { ACCOUNTS_CACHE_KEY, loadSyncConfig, type SyncConfig } from './sync/config.ts';
import type { ReadTransport } from './sync/transport.ts';
import type { Storage } from './storage/types.ts';

export type AccountsLoad = { kind: 'ok'; snapshot: AccountsSnapshot } | CallFailure;

/**
 * Reads every savings account, goal account, investment account with its instruments, credit, the
 * credits due and insurance policy, for the modules the server runs (the others are empty). All or nothing: the first call
 * that fails is the answer, so the saved snapshot is never half new and half old.
 */
export async function readAccounts(
  reader: ReadTransport,
  config: SyncConfig,
  now: () => Date = () => new Date(),
): Promise<AccountsLoad> {
  const get = (path: string) => reader.read(config.server, config.token, path);
  const bad = (what: string): CallFailure => ({ kind: 'bad-answer', detail: what });

  let savings: SavingsAccount[] = [];
  if (moduleRuns('savings')) {
    const answer = await get('/api/v1/savings/accounts');
    if (answer.kind !== 'ok') return answer;
    const parsed = parseSavingsAccounts(answer.body);
    if (!parsed) return bad('savings');
    savings = parsed;
  }

  let goals: GoalAccount[] = [];
  if (moduleRuns('goals')) {
    const answer = await get('/api/v1/goals/accounts');
    if (answer.kind !== 'ok') return answer;
    const parsed = parseGoalAccounts(answer.body);
    if (!parsed) return bad('goals');
    goals = parsed;
  }

  const investments: InvestmentAccount[] = [];
  if (moduleRuns('investments')) {
    const entitiesAnswer = await get('/api/v1/investments/entities');
    if (entitiesAnswer.kind !== 'ok') return entitiesAnswer;
    const entities = parseInvestmentAccounts(entitiesAnswer.body);
    if (!entities) return bad('investments');
    for (const entity of entities) {
      const answer = await get(`/api/v1/investments/entities/${entity.id}/instruments`);
      if (answer.kind !== 'ok') return answer;
      const instruments = parseInstruments(answer.body);
      if (!instruments) return bad('instruments');
      investments.push({ ...entity, instruments });
    }
  }

  let credits: Credit[] = [];
  let due: DueCredit[] = [];
  if (moduleRuns('credits')) {
    const creditsAnswer = await get('/api/v1/credits');
    if (creditsAnswer.kind !== 'ok') return creditsAnswer;
    const parsedCredits = parseCredits(creditsAnswer.body);
    if (!parsedCredits) return bad('credits');
    credits = parsedCredits;

    const dueAnswer = await get('/api/v1/credits/due');
    if (dueAnswer.kind !== 'ok') return dueAnswer;
    const parsedDue = parseDueCredits(dueAnswer.body);
    if (!parsedDue) return bad('credits due');
    due = parsedDue;
  }

  let insurance: InsurancePolicy[] = [];
  if (moduleRuns('insurance')) {
    const answer = await get('/api/v1/insurance');
    // A server from before the insurance module that does not list its modules has no such page.
    const missing = answer.kind === 'refused' && answer.status === 404;
    if (answer.kind !== 'ok' && !missing) return answer;
    if (answer.kind === 'ok') {
      const parsed = parseInsurancePolicies(answer.body);
      if (!parsed) return bad('insurance');
      insurance = parsed;
    }
  }

  return {
    kind: 'ok',
    snapshot: { readAt: now().toISOString(), savings, goals, investments, credits, due, insurance },
  };
}

/** Keeps the snapshot as the last known state of the accounts. */
export async function saveAccountsCache(
  storage: Storage,
  snapshot: AccountsSnapshot,
): Promise<void> {
  await storage.setSetting(ACCOUNTS_CACHE_KEY, JSON.stringify(snapshot));
}

/** The kept snapshot, or null when there is none or it cannot be understood. */
export async function loadAccountsCache(storage: Storage): Promise<AccountsSnapshot | null> {
  const stored = await storage.getSetting(ACCOUNTS_CACHE_KEY);
  if (!stored) return null;
  try {
    return parseAccountsSnapshot(JSON.parse(stored));
  } catch {
    return null;
  }
}

/**
 * Reads the accounts again and keeps them, without a word when that cannot be done (not
 * connected, no network): returns the new snapshot, or null. For screens that only use the accounts
 * as help, so the kept ones stay as they were.
 */
export async function refreshAccountsCache(
  storage: Storage,
  reader: ReadTransport,
): Promise<AccountsSnapshot | null> {
  try {
    const config = await loadSyncConfig(storage);
    if (!config) return null;
    const result = await readAccounts(reader, config);
    if (result.kind !== 'ok') return null;
    await saveAccountsCache(storage, result.snapshot);
    return result.snapshot;
  } catch {
    return null;
  }
}
