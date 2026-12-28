// Keeps what the server said about its modules (see ../server-modules.ts) on the phone, so the
// menu is right at the next start, even offline.
import { parseKeptFeatures, parseServerFeatures, type FeatureName } from '../server-features.ts';
import {
  parseServerModules,
  setServerModules,
  MODULE_NAMES,
  type ServerModules,
} from '../server-modules.ts';
import type { Storage } from '../storage/types.ts';
import { FEATURES_KEY, GOALS_CACHE_KEY, loadSyncConfig, MODULES_KEY } from './config.ts';
import type { SyncTransport } from './transport.ts';

/** The modules kept from the last answer, or null when there is none. */
export async function loadServerModules(storage: Storage): Promise<ServerModules> {
  const stored = await storage.getSetting(MODULES_KEY);
  if (!stored) return null;
  try {
    const list: unknown = JSON.parse(stored);
    return Array.isArray(list) ? MODULE_NAMES.filter((name) => list.includes(name)) : null;
  } catch {
    return null;
  }
}

/**
 * Reads the modules from a server's /info answer and keeps them, here and on the phone. An answer
 * that says nothing about modules (an older server) means all of them, so what was kept is cleared.
 * The goals kept from before are dropped when the server does not run goals, so the Goals widgets
 * stop showing them.
 */
export async function rememberServerModules(
  storage: Storage,
  infoBody: unknown,
): Promise<ServerModules> {
  const modules = parseServerModules(infoBody);
  setServerModules(modules);
  await storage.setSetting(MODULES_KEY, modules === null ? '' : JSON.stringify(modules));
  if (modules !== null && !modules.includes('goals')) await storage.setSetting(GOALS_CACHE_KEY, '');
  return modules;
}

/**
 * Reads the optional features from a server's /info answer and keeps them. The first time the
 * server lists `tags` (the phone may have sent tagged movements before, which it ignored) every
 * tagged movement is queued to be sent again; that is done before the answer is kept, so a failure
 * in between repeats it at the next sync. An answer without `features` means none.
 */
export async function rememberServerFeatures(
  storage: Storage,
  infoBody: unknown,
): Promise<FeatureName[]> {
  const features = parseServerFeatures(infoBody);
  const before = parseKeptFeatures(await storage.getSetting(FEATURES_KEY));
  if (features.includes('tags') && !before.includes('tags')) {
    await storage.requeueTaggedMovements();
  }
  await storage.setSetting(FEATURES_KEY, features.length === 0 ? '' : JSON.stringify(features));
  return features;
}

/**
 * Asks the server which modules it runs (and which optional features it has) and keeps the answer. Silent when that cannot be done (not
 * connected, no network): returns the new modules, or undefined, and what was kept stays.
 */
export async function refreshServerModules(
  storage: Storage,
  transport: Pick<SyncTransport, 'info'>,
): Promise<{ modules: ServerModules } | undefined> {
  try {
    const config = await loadSyncConfig(storage);
    if (!config) return undefined;
    const answer = await transport.info(config.server);
    if (answer.kind !== 'ok') return undefined;
    const modules = await rememberServerModules(storage, answer.body);
    await rememberServerFeatures(storage, answer.body);
    return { modules };
  } catch {
    return undefined;
  }
}
