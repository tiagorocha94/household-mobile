import type { Storage } from '../storage/types.ts';

/** The storage methods that change a movement, and so queue something to send. */
const WRITES: ReadonlySet<string | symbol> = new Set([
  'addMovement',
  'updateMovement',
  'deleteMovement',
  // Recurring movements create ordinary movements, which must be sent.
  'generateDueRecurring',
  // A confirmed pending movement becomes an ordinary movement.
  'confirmPending',
]);

/**
 * Wraps a storage so `onWrite` is called after each movement is added, changed
 * or deleted (and not when the change fails). The screens keep using the
 * storage as before; this is how a save asks for a sync without any screen
 * knowing about it.
 */
export function observeWrites(storage: Storage, onWrite: () => void): Storage {
  return new Proxy(storage, {
    get(target, property) {
      const value = Reflect.get(target, property) as unknown;
      if (typeof value !== 'function') return value;
      const method = (value as (...args: unknown[]) => unknown).bind(target);
      if (!WRITES.has(property)) return method;
      return async (...args: unknown[]) => {
        const result = await method(...args);
        onWrite();
        return result;
      };
    },
  });
}
