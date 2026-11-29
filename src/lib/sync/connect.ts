// Connecting this phone to a server (and disconnecting). Pure of the screens:
// the Settings screen calls these and shows what they return.
import { normalizePerson } from '../person.ts';
import { clearPerson, savePerson } from '../session.ts';
import type { Storage } from '../storage/types.ts';
import { clearSyncConfig, normalizeServerUrl, saveSyncConfig } from './config.ts';
import { setServerModules } from '../server-modules.ts';
import { rememberServerModules } from './modules.ts';
import { checkInfo } from './protocol.ts';
import type { CallFailure } from './responses.ts';
import type { SyncTransport } from './transport.ts';

/** Why connecting failed. Network kinds are the ones a request can fail with. */
export type ConnectError =
  | 'server-empty'
  | 'server-invalid'
  | 'server-not-https'
  | 'code-empty'
  | 'invalid-code'
  | 'person-invalid'
  | 'incompatible'
  | Exclude<CallFailure['kind'], 'unauthorized'>;

export type ConnectResult =
  | { ok: true; username: string; server: string }
  | { ok: false; error: ConnectError; retryAfterMs?: number | null; status?: number };

function failure(f: CallFailure): ConnectResult {
  switch (f.kind) {
    case 'unauthorized':
      return { ok: false, error: 'refused', status: 401 };
    case 'rate-limited':
      return { ok: false, error: 'rate-limited', retryAfterMs: f.retryAfterMs };
    case 'server-error':
    case 'refused':
      return { ok: false, error: f.kind, status: f.status };
    default:
      return { ok: false, error: f.kind };
  }
}

/**
 * Enrols this phone: checks the address, asks the server which sync version it
 * speaks, exchanges the one-time code for a device token, and stores the server,
 * the token and the person's name the server gave (the username the code was
 * made for). Nothing is stored unless every step worked. Queued changes are
 * not touched: they are sent once the engine is told the settings changed.
 */
export async function connect(
  storage: Storage,
  transport: SyncTransport,
  serverInput: string,
  codeInput: string,
): Promise<ConnectResult> {
  const server = normalizeServerUrl(serverInput);
  if (!server.ok) {
    return {
      ok: false,
      error:
        server.error === 'empty'
          ? 'server-empty'
          : server.error === 'not-https'
            ? 'server-not-https'
            : 'server-invalid',
    };
  }
  const code = codeInput.trim();
  if (code === '') return { ok: false, error: 'code-empty' };

  const info = await transport.info(server.url);
  if (info.kind !== 'ok') return failure(info);
  if (!checkInfo(info.body).ok) return { ok: false, error: 'incompatible' };

  const enrolled = await transport.enrol(server.url, code);
  if (enrolled.kind === 'invalid-code') return { ok: false, error: 'invalid-code' };
  if (enrolled.kind !== 'ok') return failure(enrolled);

  const person = normalizePerson(enrolled.username);
  if (!person.ok) return { ok: false, error: 'person-invalid' };

  await saveSyncConfig(storage, { server: server.url, token: enrolled.token });
  await savePerson(storage, person.name);
  await rememberServerModules(storage, info.body);
  return { ok: true, username: person.name, server: server.url };
}

/** Forgets the server, the token and the name. Changes not sent yet stay queued. */
export async function disconnect(storage: Storage): Promise<void> {
  await clearSyncConfig(storage);
  await clearPerson(storage);
  setServerModules(null);
}
