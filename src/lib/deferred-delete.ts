// "Undo" for a deleted movement without ever re-creating it: the real delete is held
// back until the Undo bar goes away. While it waits, the movement is only hidden from
// what the screens read, so undoing it is just forgetting the hiding. Re-adding a
// deleted movement would be a new movement for the sync server.
import { errorMessage } from './errors.ts';
import type { Movement } from './types.ts';
import type { Storage } from './storage/types.ts';

/** How long the Undo bar stays. */
export const UNDO_DELAY_MS = 6000;

/**
 * What the Undo bar shows: a delete waiting for its time (`serial` tells one from
 * the next), or the real delete having failed.
 */
export type DeletionState =
  { kind: 'waiting'; serial: number } | { kind: 'failed'; message: string } | null;

export interface DeferredDeletes {
  /** Use this wherever the screens use the storage. */
  storage: Storage;
  /** Keeps the movement: forgets the delete that is waiting. */
  undo(): void;
  /** Does the waiting delete now (the app is leaving the screen, or another delete comes). */
  flush(): Promise<void>;
  /** Closes the message of a failed delete. */
  dismiss(): void;
}

/**
 * Wraps a storage so that `deleteMovement` only hides the movement for `delayMs`, and
 * deletes it for real after that. One delete waits at a time: a second one first
 * finishes the first. `onChange` is told what the Undo bar should show.
 */
export function deferDeletes(
  storage: Storage,
  onChange: (state: DeletionState) => void,
  delayMs: number = UNDO_DELAY_MS,
): DeferredDeletes {
  let waiting: { id: number; timer: ReturnType<typeof setTimeout> } | null = null;
  let serial = 0;

  async function commit(): Promise<void> {
    const current = waiting;
    if (!current) return;
    waiting = null;
    clearTimeout(current.timer);
    try {
      await storage.deleteMovement(current.id);
      onChange(null);
    } catch (e) {
      onChange({ kind: 'failed', message: errorMessage(e) });
    }
  }

  const hide = (movements: Movement[]): Movement[] =>
    waiting ? movements.filter((m) => m.id !== waiting?.id) : movements;

  const wrapped = new Proxy(storage, {
    get(target, property) {
      const value = Reflect.get(target, property) as unknown;
      if (typeof value !== 'function') return value;
      const method = (value as (...args: unknown[]) => unknown).bind(target);
      switch (property) {
        case 'deleteMovement':
          return async (id: number): Promise<void> => {
            await commit();
            // An unknown id fails here, as the real delete would.
            if (!(await storage.getMovement(id))) return storage.deleteMovement(id);
            serial += 1;
            waiting = { id, timer: setTimeout(() => void commit(), delayMs) };
            onChange({ kind: 'waiting', serial });
          };
        case 'listMovements':
        case 'listMovementsBetween':
          return async (...args: unknown[]) => hide((await method(...args)) as Movement[]);
        case 'getMovement':
          return async (id: number) => (waiting?.id === id ? null : await method(id));
        default:
          return method;
      }
    },
  });

  return {
    storage: wrapped,
    undo() {
      if (!waiting) return;
      clearTimeout(waiting.timer);
      waiting = null;
      onChange(null);
    },
    flush: commit,
    dismiss() {
      onChange(null);
    },
  };
}
