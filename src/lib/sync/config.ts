// The sync settings, kept in the settings table: where the server is, the
// device token it gave this phone. A phone that has them syncs; to stop, disconnect.
import type { Storage } from '../storage/types.ts';

export const SERVER_KEY = 'sync.server';
export const TOKEN_KEY = 'sync.token';
/** The goals last read from the server (goals-load.ts); forgotten with the server. */
export const GOALS_CACHE_KEY = 'goals.cache';
/** The savings, investment accounts and credits last read from the server (accounts-load.ts). */
/** Which modules the server runs, as last said (see ../server-modules.ts). */
export const MODULES_KEY = 'server.modules';
/** The optional features the server listed in its last /info answer (a JSON list), or ''. */
export const FEATURES_KEY = 'server.features';

export const ACCOUNTS_CACHE_KEY = 'accounts.cache';
export const BUDGET_CACHE_KEY = 'budget.cache';
/** The person's own account balance last read from the server (balance-load.ts). */
export const BALANCE_CACHE_KEY = 'balance.cache';

/** A phone that has been enrolled with a server. */
export interface SyncConfig {
  /** The server's address without a trailing slash, such as `https://pc.tailnet.ts.net`. */
  server: string;
  /** The device token. A secret: it is never shown or exported. */
  token: string;
}

type ServerUrlError = 'empty' | 'invalid' | 'not-https';

export type ServerUrlResult = { ok: true; url: string } | { ok: false; error: ServerUrlError };

/**
 * Checks a typed server address and returns it in the form that is stored:
 * `https` only (Android refuses plain HTTP, and the token must not travel
 * unprotected), no credentials, query or fragment, and no trailing slash.
 */
export function normalizeServerUrl(input: string): ServerUrlResult {
  const text = input.trim();
  if (text === '') return { ok: false, error: 'empty' };
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, error: 'invalid' };
  }
  if (url.protocol !== 'https:') {
    return { ok: false, error: url.protocol === 'http:' ? 'not-https' : 'invalid' };
  }
  if (url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '') {
    return { ok: false, error: 'invalid' };
  }
  return { ok: true, url: url.origin + url.pathname.replace(/\/+$/, '') };
}

/** The stored settings, or null when this phone has not been enrolled. */
export async function loadSyncConfig(storage: Storage): Promise<SyncConfig | null> {
  const server = await storage.getSetting(SERVER_KEY);
  const token = await storage.getSetting(TOKEN_KEY);
  if (!server || !token) return null;
  return { server, token };
}

/** Stores the result of an enrolment. */
export async function saveSyncConfig(
  storage: Storage,
  config: { server: string; token: string },
): Promise<void> {
  await storage.setSetting(SERVER_KEY, config.server);
  await storage.setSetting(TOKEN_KEY, config.token);
}

/** Forgets the server and the token (disconnecting). The queued changes stay. */
export async function clearSyncConfig(storage: Storage): Promise<void> {
  await storage.setSetting(SERVER_KEY, '');
  await storage.setSetting(TOKEN_KEY, '');
  await storage.setSetting(GOALS_CACHE_KEY, '');
  await storage.setSetting(BUDGET_CACHE_KEY, '');
  await storage.setSetting(BALANCE_CACHE_KEY, '');
  await storage.setSetting(ACCOUNTS_CACHE_KEY, '');
  await storage.setSetting(MODULES_KEY, '');
  await storage.setSetting(FEATURES_KEY, '');
}
