// The person's own account balance for the app: the last figure read from the server, what still
// waits to be sent (added to it), and when to read them again. App.svelte only shows the result.
import { NOTHING_UNSENT, unsentEffect, type UnsentEffect } from './account-balance.ts';
import {
  loadBalanceSnapshot,
  readBalance,
  saveBalanceSnapshot,
  type BalanceSnapshot,
} from './balance-load.ts';
import { CATEGORIES } from './categories.ts';
import { currentMonth } from './date.ts';
import type { Storage } from './storage/index.ts';
import { createReader } from './sync/client.ts';
import { loadSyncConfig } from './sync/config.ts';
import type { Sync } from './sync/start.ts';

/** What the balance follows. Each is a function, so the effects see the current value. */
export interface AccountInputs {
  /** The open storage; null while the app is still starting. */
  storage: () => Storage | null;
  /** The connected person; connecting or disconnecting changes whether there is a balance. */
  person: () => string | null;
  /** Changes when the app came back to the foreground or something was saved. */
  refresh: () => number;
  /** The running sync, or null when it could not start. */
  sync: () => Sync | null;
}

export interface AccountState {
  /** The last balance read from the server; null until one has been read. */
  readonly balance: BalanceSnapshot | null;
  /** What waits to be sent, which the balance adds. */
  readonly unsent: UnsentEffect;
  /** The figure to show: the last reading plus the new movements not yet sent; null when none. */
  readonly now: number | null;
}

const directionOf = (category: string) => CATEGORIES.find((c) => c.name === category)?.direction;

/** Must be called while a component is starting, because it sets up effects. */
export function createAccountState(inputs: AccountInputs): AccountState {
  let balance = $state.raw<BalanceSnapshot | null>(null);
  let unsent = $state.raw<UnsentEffect>(NOTHING_UNSENT);
  const reader = createReader();
  let run = 0;
  const now = $derived(
    balance && balance.balanceCents !== null ? balance.balanceCents + unsent.netCents : null,
  );

  // Shows the kept figure at once, then asks the server for a new one. Not connected: nothing.
  // Failing to read never stops anything: the kept figure stays, and says how old it is. Answers
  // whether a new figure was read.
  async function loadBalance(storage: Storage): Promise<boolean> {
    const mine = ++run;
    const config = await loadSyncConfig(storage);
    if (!config) {
      if (mine === run) balance = null;
      return false;
    }
    if (balance === null) {
      const kept = await loadBalanceSnapshot(storage);
      if (mine === run) balance = kept;
    }
    const result = await readBalance(reader, config, currentMonth());
    if (result.kind !== 'ok') return false;
    await saveBalanceSnapshot(storage, result.snapshot);
    if (mine === run) balance = result.snapshot;
    return true;
  }

  async function loadUnsent(storage: Storage) {
    const [newOnes, counts] = await Promise.all([
      storage.listUnsentNewMovements(),
      storage.countOperations(),
    ]);
    unsent = unsentEffect(newOnes, counts.pending, currentMonth(), directionOf);
  }

  $effect(() => {
    const storage = inputs.storage();
    if (!storage) return;
    void inputs.person();
    void inputs.refresh();
    void loadBalance(storage).catch(() => {});
    void loadUnsent(storage).catch(() => {});
  });

  // Sent movements are in the server's figure: read it again, and only then stop adding them.
  $effect(() => {
    const storage = inputs.storage();
    const handle = inputs.sync();
    if (!storage || !handle) return;
    let last = handle.engine.status().pending;
    return handle.subscribe((status) => {
      const fewer = status.pending < last;
      last = status.pending;
      const reload = fewer
        ? loadBalance(storage).then((read) => (read ? loadUnsent(storage) : undefined))
        : loadUnsent(storage);
      void reload.catch(() => {});
    });
  });

  return {
    get balance() {
      return balance;
    },
    get unsent() {
      return unsent;
    },
    get now() {
      return now;
    },
  };
}
