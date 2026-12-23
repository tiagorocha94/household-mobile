// The sync engine: sends what is in the outbox to the server, one batch at a
// time, and keeps track of how it went. It never blocks the app and never loses
// a change: an operation leaves the outbox only when the server confirms it.
import type { Storage } from '../storage/types.ts';
import { loadSyncConfig } from './config.ts';
import type { FeatureName } from '../server-features.ts';
import { rememberServerFeatures, rememberServerModules } from './modules.ts';
import {
  buildBatch,
  checkInfo,
  MAX_BATCH,
  readResponse,
  type OperationOutcome,
} from './protocol.ts';
import { decideStart } from './retry.ts';
import type { CallFailure } from './responses.ts';
import type { SyncTransport } from './transport.ts';

/** The settings key holding when the last sync finished (a timestamp in ms). */
export const LAST_SYNC_KEY = 'sync.lastAt';

/** Most batches one run sends, so a run always ends. */
const MAX_BATCHES_PER_RUN = 50;
/** How long a request waits for more changes before it syncs. */
const DEBOUNCE_MS = 1_000;

type SyncPhase = 'not-configured' | 'idle' | 'syncing' | 'waiting' | 'revoked' | 'incompatible';

/** What went wrong, for the screens to word. */
export type SyncProblem = CallFailure | { kind: 'incompatible'; serverSyncApi: number | null };

export interface SyncStatus {
  phase: SyncPhase;
  /** Operations waiting to be sent. */
  pending: number;
  /** Operations the server refused. */
  attention: number;
  /** When a sync last finished, as a timestamp in milliseconds. */
  lastSyncAt: number | null;
  /** Why the last attempt failed; null after a success. */
  problem: SyncProblem | null;
}

export type RunResult =
  | { kind: 'skipped'; why: string }
  | { kind: 'done'; sent: number; rejected: number }
  | { kind: 'failed'; problem: SyncProblem };

export interface Timers {
  /** Calls `fn` after `ms`; returns a function that cancels it. */
  set(fn: () => void, ms: number): () => void;
}

const realTimers: Timers = {
  set(fn, ms) {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
};

export interface EngineOptions {
  storage: Storage;
  transport: SyncTransport;
  now?: () => number;
  timers?: Timers;
  onChange?: (status: SyncStatus) => void;
}

export class SyncEngine {
  private readonly storage: Storage;
  private readonly transport: SyncTransport;
  private readonly now: () => number;
  private readonly timers: Timers;
  private readonly onChange: (status: SyncStatus) => void;

  private current: Promise<RunResult> | null = null;
  private again = false;
  private revoked = false;
  private incompatible = false;
  private compatible = false;
  /** What the server said it can do, read with /info before the first batch of a run. */
  private features: readonly FeatureName[] = [];
  private cancelDebounce: (() => void) | null = null;
  private snapshot: SyncStatus = {
    phase: 'not-configured',
    pending: 0,
    attention: 0,
    lastSyncAt: null,
    problem: null,
  };

  constructor(options: EngineOptions) {
    this.storage = options.storage;
    this.transport = options.transport;
    this.now = options.now ?? Date.now;
    this.timers = options.timers ?? realTimers;
    this.onChange = options.onChange ?? (() => {});
  }

  /** The last known status. */
  status(): SyncStatus {
    return this.snapshot;
  }

  /** Reads what is stored (counts, the last sync) so the status is right from the start. */
  async start(): Promise<void> {
    const stored = await this.storage.getSetting(LAST_SYNC_KEY);
    const lastSyncAt = stored !== null && /^\d+$/.test(stored) ? Number(stored) : null;
    await this.publish({ lastSyncAt });
  }

  /** Asks for a sync soon. Many requests in a row become one. */
  request(): void {
    if (this.cancelDebounce) return;
    this.cancelDebounce = this.timers.set(() => {
      this.cancelDebounce = null;
      void this.run();
    }, DEBOUNCE_MS);
  }

  /** Forget a revoked or incompatible state: the settings changed (an enrolment, a disconnect). */
  async configChanged(): Promise<void> {
    this.revoked = false;
    this.incompatible = false;
    this.compatible = false;
    await this.publish({ problem: null });
  }

  /**
   * Runs a sync now. Nothing is ever retried by itself: a sync starts when the app opens, comes
   * back to the front, a movement changes, or the person asks. Only one sync runs at a time: asking during one makes it look for
   * newer changes once more when it ends, and returns the running sync's result.
   */
  run(): Promise<RunResult> {
    if (this.current) {
      this.again = true;
      return this.current;
    }
    this.current = this.execute().then((result) => {
      this.current = null;
      // Asked again while running: look once more for newer changes, but not
      // after a failure (that would be a retry; the next open, save or button does that).
      const again = this.again;
      this.again = false;
      if (again && result.kind !== 'failed') void this.run();
      return result;
    });
    return this.current;
  }

  private async execute(): Promise<RunResult> {
    try {
      return await this.attempt();
    } catch (error) {
      // Something local failed (the storage, say). Nothing was acknowledged,
      // so try again later like any other failure.
      const detail = error instanceof Error ? error.message : String(error);
      return this.fail({ kind: 'bad-answer', detail }).catch((): RunResult => ({
        kind: 'skipped',
        why: 'error',
      }));
    }
  }

  private async attempt(): Promise<RunResult> {
    const config = await loadSyncConfig(this.storage);
    const decision = decideStart({
      configured: config !== null,
      revoked: this.revoked,
      incompatible: this.incompatible,
      running: false,
    });
    if (!decision.start || config === null) {
      await this.publish({});
      return { kind: 'skipped', why: decision.start ? 'not-configured' : decision.why };
    }

    // Nothing changed since the last sync: do not even touch the network.
    if ((await this.storage.countOperations()).pending === 0) {
      await this.publish(this.snapshot.phase === 'waiting' ? { phase: 'idle', problem: null } : {});
      return { kind: 'skipped', why: 'nothing-to-send' };
    }
    await this.publish({ phase: 'syncing' });
    const { server, token } = config;

    if (!this.compatible) {
      const info = await this.transport.info(server);
      if (info.kind !== 'ok') return this.fail(info);
      const check = checkInfo(info.body);
      if (!check.ok) {
        this.incompatible = true;
        const problem: SyncProblem = {
          kind: 'incompatible',
          serverSyncApi: check.reason === 'incompatible' ? check.serverSyncApi : null,
        };
        await this.publish({ phase: 'incompatible', problem });
        return { kind: 'failed', problem };
      }
      this.compatible = true;
      await rememberServerModules(this.storage, info.body);
      this.features = await rememberServerFeatures(this.storage, info.body);
    }

    let sentCount = 0;
    let rejectedCount = 0;
    for (let batches = 0; batches < MAX_BATCHES_PER_RUN; batches++) {
      const pending = await this.storage.listPendingOperations(MAX_BATCH);
      if (pending.length === 0) break;
      const { request, sent } = buildBatch(pending, MAX_BATCH, this.features);
      await this.storage.markOperationsAttempted(sent.map((s) => s.syncId));

      const answer = await this.transport.send(server, token, request);
      if (answer.kind === 'unauthorized') {
        this.revoked = true;
        const problem: SyncProblem = { kind: 'unauthorized' };
        await this.publish({ phase: 'revoked', problem });
        return { kind: 'failed', problem };
      }
      if (answer.kind !== 'ok') return this.fail(answer);

      const read = readResponse(answer.body, sent);
      if (!read.ok) return this.fail({ kind: 'bad-answer', detail: read.problem });
      await this.apply(read.outcomes);
      sentCount += read.outcomes.length;
      rejectedCount += read.outcomes.filter((o) => o.kind === 'rejected').length;
      await this.publish({});
    }

    const lastSyncAt = this.now();
    await this.storage.setSetting(LAST_SYNC_KEY, String(lastSyncAt));
    await this.publish({ phase: 'idle', problem: null, lastSyncAt });
    return { kind: 'done', sent: sentCount, rejected: rejectedCount };
  }

  private async apply(outcomes: OperationOutcome[]): Promise<void> {
    for (const outcome of outcomes) {
      if (outcome.kind === 'ok') {
        await this.storage.acknowledgeOperation(outcome.syncId, outcome.version);
      } else {
        await this.storage.rejectOperation(outcome.syncId, outcome.version, outcome.reason);
      }
    }
  }

  /** A failure: keep everything, schedule nothing. The next open, save or "Sync now" tries again. */
  private async fail(problem: CallFailure): Promise<RunResult> {
    this.compatible = false;
    await this.publish({ phase: 'waiting', problem });
    return { kind: 'failed', problem };
  }

  /** Updates the status, with the counts read fresh, and tells the listener. */
  private async publish(change: Partial<SyncStatus>): Promise<void> {
    const counts = await this.storage.countOperations();
    const config = await loadSyncConfig(this.storage);
    const next: SyncStatus = { ...this.snapshot, ...change, ...counts };
    if (change.phase === undefined) {
      next.phase = this.revoked
        ? 'revoked'
        : this.incompatible
          ? 'incompatible'
          : config === null
            ? 'not-configured'
            : this.snapshot.phase === 'waiting' || this.snapshot.phase === 'syncing'
              ? this.snapshot.phase
              : 'idle';
    }
    this.snapshot = next;
    this.onChange(next);
  }
}
