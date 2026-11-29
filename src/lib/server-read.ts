// The part of reading a page from the server that every such page repeats: finding the connection,
// asking, keeping the answer, and saying whether it is still reading or why it failed. Each page
// keeps its own answer; this keeps only the state that tells how the last read went.
import type { Storage } from './storage/types.ts';
import { loadSyncConfig, type SyncConfig } from './sync/config.ts';
import type { CallFailure } from './sync/responses.ts';

/** Why a page has nothing newer: the phone is not connected, or the call failed. */
export type ReadFailure = CallFailure | 'not-connected';

/** What a page's read gives back: its answer, or the failure. */
export type ReadAnswer<S> = { kind: 'ok'; snapshot: S } | CallFailure;

/** The page's own texts for each way a read can fail. */
export interface FailureTexts {
  notConnected: string;
  unauthorized: string;
  offline: string;
  failed: string;
}

/** The sentence that says why a page could not read, in the page's own words. */
export function failureMessage(failure: ReadFailure, texts: FailureTexts): string {
  if (failure === 'not-connected') return texts.notConnected;
  if (failure.kind === 'unauthorized') return texts.unauthorized;
  if (failure.kind === 'network' || failure.kind === 'timeout') return texts.offline;
  return texts.failed;
}

export interface ServerReadSource<S> {
  /** The open storage; a function, so a page always passes the one it has now. */
  storage: () => Storage;
  /** Asks the server; the page decides what is asked and how the answer is checked. */
  read: (config: SyncConfig) => Promise<ReadAnswer<S>>;
  /** Called with every answer that arrived, so the page keeps and saves it. */
  keep: (snapshot: S) => Promise<void> | void;
  /** Called when the state changes, so the page shows it. */
  onchange: (state: ServerReadState) => void;
}

/** How the last read went. */
export interface ServerReadState {
  loading: boolean;
  failure: ReadFailure | null;
}

export interface ServerRead {
  /** Reads once. Overlapping reads are allowed; only the newest sets loading and failure. */
  refresh: () => Promise<void>;
  /** Forgets a failure that was for something no longer shown, such as another month. */
  clearFailure: () => void;
}

/** Makes a page's reader; the page keeps the state it is told about in `onchange`. */
export function createServerRead<S>(source: ServerReadSource<S>): ServerRead {
  let run = 0;
  let state: ServerReadState = { loading: true, failure: null };
  const set = (next: ServerReadState) => {
    state = next;
    source.onchange(state);
  };

  return {
    async refresh() {
      const mine = ++run;
      set({ loading: true, failure: state.failure });
      const config = await loadSyncConfig(source.storage());
      if (!config) {
        if (mine === run) set({ loading: false, failure: 'not-connected' });
        return;
      }
      const result = await source.read(config);
      if (result.kind === 'ok') await source.keep(result.snapshot);
      // An answer for something that is no longer shown is kept, but changes nothing on screen.
      if (mine !== run) return;
      set({ loading: false, failure: result.kind === 'ok' ? null : result });
    },
    clearFailure() {
      set({ loading: state.loading, failure: null });
    },
  };
}
