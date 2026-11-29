// The state of something a screen loads, and one way to fill it in that ignores
// answers that arrive after the screen has moved on.
import { errorMessage } from './errors.ts';

export type Loaded<T> =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; value: T };

/**
 * Waits for `promise` and hands the outcome to `apply` as `ready` or `error`,
 * unless `isStale()` says the screen has since asked for something else, in
 * which case the outcome is dropped.
 */
export function settle<T>(
  promise: Promise<T>,
  apply: (state: Loaded<T>) => void,
  isStale: () => boolean,
): void {
  promise.then(
    (value) => {
      if (!isStale()) apply({ kind: 'ready', value });
    },
    (error: unknown) => {
      if (!isStale()) apply({ kind: 'error', message: errorMessage(error) });
    },
  );
}
