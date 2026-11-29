// The words for what the sync is doing, for the Settings screen. Pure: the
// screen passes the engine's status and gets texts back.
import { getLocale, t } from '../i18n/index.ts';
import type { ConnectError, ConnectResult } from './connect.ts';
import type { SyncProblem, SyncStatus } from './engine.ts';
import { SUPPORTED_SYNC_API } from './protocol.ts';

/** A moment as the person's language writes it, such as "29 Oct 2026, 18:05". */
function formatMoment(ms: number): string {
  return new Intl.DateTimeFormat(getLocale() === 'pt' ? 'pt-PT' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(ms));
}

/** Why the last attempt failed, in words. */
export function problemText(problem: SyncProblem): string {
  switch (problem.kind) {
    case 'network':
      return t('sync.problem.network');
    case 'timeout':
      return t('sync.problem.timeout');
    case 'unauthorized':
      return t('sync.status.revoked');
    case 'rate-limited':
      return t('sync.problem.rateLimited');
    case 'server-error':
      return t('sync.problem.server', { status: problem.status });
    case 'refused':
      return t('sync.problem.refused', { status: problem.status });
    case 'bad-answer':
      return t('sync.problem.badAnswer');
    case 'incompatible':
      return incompatibleText(problem.serverSyncApi);
  }
}

function incompatibleText(serverSyncApi: number | null): string {
  return serverSyncApi === null
    ? t('sync.status.incompatibleUnknown')
    : t('sync.status.incompatible', { server: serverSyncApi, app: SUPPORTED_SYNC_API });
}

/** What went wrong when connecting, in words. */
export function connectErrorText(result: Extract<ConnectResult, { ok: false }>): string {
  const error: ConnectError = result.error;
  switch (error) {
    case 'server-empty':
      return t('sync.error.serverEmpty');
    case 'server-invalid':
      return t('sync.error.serverInvalid');
    case 'server-not-https':
      return t('sync.error.serverNotHttps');
    case 'code-empty':
      return t('sync.error.codeEmpty');
    case 'invalid-code':
      return t('sync.error.invalidCode');
    case 'person-invalid':
      return t('sync.error.person');
    case 'incompatible':
      return incompatibleText(null);
    case 'network':
      return t('sync.problem.network');
    case 'timeout':
      return t('sync.problem.timeout');
    case 'rate-limited':
      return t('sync.problem.rateLimited');
    case 'server-error':
      return t('sync.problem.server', { status: result.status ?? 0 });
    case 'refused':
      return t('sync.problem.refused', { status: result.status ?? 0 });
    case 'bad-answer':
      return t('sync.problem.badAnswer');
  }
}

export interface StatusText {
  /** The main line: what the sync is doing or how it ended. */
  headline: string;
  /** Why it is waiting or stopped, when it is. */
  detail: string | null;
  /** When the last sync finished, or that there has not been one. */
  lastSync: string;
  /** What the server refused, when it refused something. */
  attention: string | null;
  /** How the headline should be styled. */
  tone: 'ok' | 'busy' | 'warn';
}

/**
 * The texts for a connected phone. `firstReason` is the reason the server gave
 * for the oldest refused movement.
 */
export function describeStatus(status: SyncStatus, firstReason: string | null): StatusText {
  const lastSync =
    status.lastSyncAt === null
      ? t('sync.neverSynced')
      : t('sync.lastSync', { time: formatMoment(status.lastSyncAt) });
  const attention =
    status.attention > 0
      ? t('sync.attention', { count: status.attention, reason: firstReason ?? '' })
      : null;

  switch (status.phase) {
    case 'syncing':
      return {
        headline: t('sync.status.sending', { count: status.pending }),
        detail: null,
        lastSync,
        attention,
        tone: 'busy',
      };
    case 'waiting':
      return {
        headline: status.problem ? problemText(status.problem) : '',
        detail: t('sync.status.waitingHint', { count: status.pending }),
        lastSync,
        attention,
        tone: 'warn',
      };
    case 'revoked':
      return {
        headline: t('sync.status.revoked'),
        detail: null,
        lastSync,
        attention,
        tone: 'warn',
      };
    case 'incompatible':
      return {
        headline: problemText(
          status.problem?.kind === 'incompatible'
            ? status.problem
            : { kind: 'incompatible', serverSyncApi: null },
        ),
        detail: null,
        lastSync,
        attention,
        tone: 'warn',
      };
    default:
      return {
        headline:
          status.pending === 0
            ? t('sync.status.allSent')
            : t('sync.status.pending', { count: status.pending }),
        detail: null,
        lastSync,
        attention,
        tone: status.pending === 0 ? 'ok' : 'busy',
      };
  }
}
