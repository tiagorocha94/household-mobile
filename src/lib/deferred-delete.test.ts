import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deferDeletes, UNDO_DELAY_MS, type DeletionState } from './deferred-delete.ts';
import { MemoryStorage } from './storage/memory.ts';
import type { Movement } from './types.ts';

const march = (day: string, amountCents: number) => ({
  date: `2026-03-${day}`,
  category: 'Groceries',
  amountCents,
  note: null,
});

async function setup() {
  const inner = new MemoryStorage();
  const states: DeletionState[] = [];
  const deferred = deferDeletes(inner, (state) => states.push(state));
  const first = await inner.addMovement(march('10', 1000));
  const second = await inner.addMovement(march('11', 2000));
  return { inner, states, deferred, first, second };
}

/** Tells the storage the server has every movement, as after a successful send. */
async function markAllSent(inner: MemoryStorage): Promise<void> {
  for (const operation of await inner.listPendingOperations(100)) {
    await inner.markOperationsAttempted([operation.syncId]);
    await inner.acknowledgeOperation(operation.syncId, operation.version);
  }
}

describe('deferDeletes', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('hides the movement from what the screens read, without deleting it yet', async () => {
    const { inner, states, deferred, first, second } = await setup();
    await deferred.storage.deleteMovement(first.id);

    expect(states).toEqual([{ kind: 'waiting', serial: 1 }]);
    const month = await deferred.storage.listMovements('2026-03');
    expect(month.map((m: Movement) => m.id)).toEqual([second.id]);
    const range = await deferred.storage.listMovementsBetween('2026-01', '2026-12');
    expect(range.map((m: Movement) => m.id)).toEqual([second.id]);
    expect(await deferred.storage.getMovement(first.id)).toBeNull();
    // It is still there for real.
    expect(await inner.getMovement(first.id)).not.toBeNull();
  });

  it('undoing keeps the very same movement and tells sync nothing', async () => {
    const { inner, states, deferred, first } = await setup();
    await markAllSent(inner);
    const before = await inner.getMovement(first.id);

    await deferred.storage.deleteMovement(first.id);
    deferred.undo();
    await vi.advanceTimersByTimeAsync(UNDO_DELAY_MS * 2);

    expect(states.at(-1)).toBeNull();
    expect(await deferred.storage.getMovement(first.id)).toEqual(before);
    expect(await inner.countOperations()).toEqual({ pending: 0, attention: 0 });
  });

  it('deletes for real once the time is over, and queues exactly one delete for sync', async () => {
    const { inner, states, deferred, first } = await setup();
    await markAllSent(inner);

    await deferred.storage.deleteMovement(first.id);
    await vi.advanceTimersByTimeAsync(UNDO_DELAY_MS - 1);
    expect(await inner.getMovement(first.id)).not.toBeNull();

    await vi.advanceTimersByTimeAsync(1);
    expect(await inner.getMovement(first.id)).toBeNull();
    expect(states.at(-1)).toBeNull();
    const operations = await inner.listPendingOperations(100);
    expect(operations.map((o) => o.op)).toEqual(['delete']);
  });

  it('a second delete finishes the first one, and only the last can be undone', async () => {
    const { inner, states, deferred, first, second } = await setup();
    await deferred.storage.deleteMovement(first.id);
    await deferred.storage.deleteMovement(second.id);

    expect(await inner.getMovement(first.id)).toBeNull();
    expect(await inner.getMovement(second.id)).not.toBeNull();
    expect(states.at(-1)).toEqual({ kind: 'waiting', serial: 2 });

    deferred.undo();
    expect(await deferred.storage.getMovement(second.id)).not.toBeNull();
  });

  it('flush deletes at once, for when the app goes to the background', async () => {
    const { inner, deferred, first } = await setup();
    await deferred.storage.deleteMovement(first.id);
    await deferred.flush();
    expect(await inner.getMovement(first.id)).toBeNull();
    // The timer is gone: nothing is deleted twice.
    await vi.advanceTimersByTimeAsync(UNDO_DELAY_MS * 2);
  });

  it('says so when the real delete fails, and the movement comes back', async () => {
    const { inner, states, deferred, first } = await setup();
    await deferred.storage.deleteMovement(first.id);
    vi.spyOn(inner, 'deleteMovement').mockRejectedValueOnce(new Error('disk full'));
    await vi.advanceTimersByTimeAsync(UNDO_DELAY_MS);

    expect(states.at(-1)).toEqual({ kind: 'failed', message: 'disk full' });
    expect(await deferred.storage.getMovement(first.id)).not.toBeNull();
    deferred.dismiss();
    expect(states.at(-1)).toBeNull();
  });

  it('refuses an unknown movement as the storage does', async () => {
    const { deferred } = await setup();
    await expect(deferred.storage.deleteMovement(999)).rejects.toThrow();
  });

  it('passes everything else through', async () => {
    const { deferred } = await setup();
    const added = await deferred.storage.addMovement(march('12', 300));
    expect(added.amountCents).toBe(300);
    expect(await deferred.storage.listRecurring()).toEqual([]);
  });
});
