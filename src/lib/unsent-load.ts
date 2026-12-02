// The new movements still waiting to be sent, for the pages that add them to what the server said.
import type { Storage } from './storage/types.ts';
import type { Unsent } from './unsent-overlay.ts';

/** Never throws: when they cannot be read, the page just shows what the server said. */
export async function loadUnsent(storage: Storage): Promise<Unsent[]> {
  try {
    return await storage.listUnsentNewMovements();
  } catch {
    return [];
  }
}
