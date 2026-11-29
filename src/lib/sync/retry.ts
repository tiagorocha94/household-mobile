// Whether a sync should start now.

/** Where a sync stands, as far as deciding to start one goes. */
export interface SyncState {
  /** A device token and server address are stored. */
  configured: boolean;
  /** The server answered 401: the device was revoked. Enrol again. */
  revoked: boolean;
  /** The server speaks another protocol version than this app. */
  incompatible: boolean;
  /** A sync is running. */
  running: boolean;
}

export type StartDecision =
  | { start: true }
  | { start: false; why: 'not-configured' | 'revoked' | 'incompatible' | 'running' };

/**
 * Decides whether a sync should start: an enrolled phone always syncs, except for a
 * revoked device, an incompatible server or a sync already running.
 */
export function decideStart(state: SyncState): StartDecision {
  if (!state.configured) return { start: false, why: 'not-configured' };
  if (state.revoked) return { start: false, why: 'revoked' };
  if (state.incompatible) return { start: false, why: 'incompatible' };
  if (state.running) return { start: false, why: 'running' };
  return { start: true };
}
