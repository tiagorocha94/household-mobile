// Starts syncing when the app opens: creates the engine, makes the screens'
// storage report saves to it, and asks for a sync when the app starts, when it
// comes back to the foreground, and after a save. There is no timer that wakes
// the app: nothing syncs while it is closed.
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type { Storage } from '../storage/types.ts';
import { createTransport } from './client.ts';
import { loadSyncConfig, SERVER_KEY } from './config.ts';
import { connect, disconnect, type ConnectResult } from './connect.ts';
import { SyncEngine, type SyncStatus } from './engine.ts';
import { observeWrites } from './observe.ts';
import { configuredServer } from './server.ts';
import type { SyncTransport } from './transport.ts';

/** Calls `callback` whenever the app comes to the foreground; returns how to stop. */
export type ForegroundSource = (callback: () => void) => () => void;

/** The phone's app state on Android, the page's visibility in a browser. */
export const defaultForegroundSource: ForegroundSource = (callback) => {
  if (Capacitor.isNativePlatform()) {
    const handle = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) callback();
    });
    return () => {
      void handle.then((h) => h.remove());
    };
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') callback();
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => document.removeEventListener('visibilitychange', onVisible);
};

export interface Sync {
  /** Give the screens this storage: saving through it asks for a sync. */
  storage: Storage;
  engine: SyncEngine;
  /** Calls `listener` with every new status; returns how to stop. */
  subscribe(listener: (status: SyncStatus) => void): () => void;
  /**
   * Enrols this phone (see connect.ts). When it works, the engine is told the
   * settings changed and starts sending everything that is waiting.
   */
  connect(server: string, code: string): Promise<ConnectResult>;
  /** Forgets the server and the token; what is waiting stays queued. */
  disconnect(): Promise<void>;
  /** Stops listening for the app coming to the foreground. */
  stop(): void;
}

export interface StartOptions {
  transport?: SyncTransport;
  foreground?: ForegroundSource;
  onChange?: (status: SyncStatus) => void;
}

/** A build that names another server than the one stored points the phone at the new one. */
async function alignServer(storage: Storage): Promise<void> {
  const fixed = configuredServer();
  const config = await loadSyncConfig(storage);
  if (fixed && config && config.server !== fixed) await storage.setSetting(SERVER_KEY, fixed);
}

/** Starts syncing over `storage`, and asks for a first sync now. */
export async function startSync(storage: Storage, options: StartOptions = {}): Promise<Sync> {
  const transport = options.transport ?? createTransport();
  const listeners = new Set<(status: SyncStatus) => void>();
  const engine = new SyncEngine({
    storage,
    transport,
    onChange: (status) => {
      options.onChange?.(status);
      for (const listener of [...listeners]) listener(status);
    },
  });
  await alignServer(storage);
  await engine.start();
  const stopForeground = (options.foreground ?? defaultForegroundSource)(() => engine.request());
  engine.request();
  return {
    storage: observeWrites(storage, () => engine.request()),
    engine,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async connect(server, code) {
      const result = await connect(storage, transport, server, code);
      if (result.ok) {
        await engine.configChanged();
        void engine.run();
      }
      return result;
    },
    async disconnect() {
      await disconnect(storage);
      await engine.configChanged();
    },
    stop: stopForeground,
  };
}
