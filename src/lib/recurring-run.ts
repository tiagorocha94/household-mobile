// Creates the recurring movements that are due. The app calls it when it opens
// and when it comes back to the foreground (there is no background work).
import { today } from './date.ts';
import type { Storage } from './storage/types.ts';
import type { Movement } from './types.ts';

/**
 * Returns a function that creates what is due and says what it created. Only
 * one run is in flight at a time: a call made while another is running waits
 * for it and reports nothing, so the same movements are never reported twice.
 */
export function createRecurringRunner(
  storage: Pick<Storage, 'generateDueRecurring'>,
  clock: () => string = today,
): () => Promise<Movement[]> {
  let running: Promise<Movement[]> | null = null;
  return () => {
    if (running)
      return running.then(
        () => [],
        () => [],
      );
    const run = storage.generateDueRecurring(clock()).finally(() => {
      running = null;
    });
    running = run;
    return run;
  };
}
