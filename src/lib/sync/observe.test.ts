import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../storage/memory.ts';
import { observeWrites } from './observe.ts';

const input = { date: '2026-03-10', category: 'dining', amountCents: 100, note: null };

describe('observeWrites', () => {
  it('reports each add, edit and delete, once, after it is stored', async () => {
    let writes = 0;
    const seen: number[] = [];
    const inner = new MemoryStorage();
    const s = observeWrites(inner, () => {
      writes += 1;
      seen.push(
        [...(inner as unknown as { movements: Map<number, unknown> }).movements.keys()].length,
      );
    });

    const m = await s.addMovement(input);
    await s.updateMovement(m.id, { ...input, amountCents: 200 });
    expect(writes).toBe(2);
    await s.deleteMovement(m.id);
    expect(writes).toBe(3);
    // The movement was already stored when each call was reported.
    expect(seen).toEqual([1, 1, 0]);
  });

  it('reports the movements a recurring movement creates', async () => {
    let writes = 0;
    const s = observeWrites(new MemoryStorage(), () => (writes += 1));
    await s.addRecurring({
      category: 'rent',
      amountCents: 100,
      note: null,
      frequency: 'monthly',
      startDate: '2026-03-01',
      endDate: null,
      active: true,
      auto: true,
    });
    expect(writes).toBe(0);
    await s.generateDueRecurring('2026-03-01');
    expect(writes).toBe(1);
  });

  it('stays silent for reads, settings and the outbox', async () => {
    let writes = 0;
    const s = observeWrites(new MemoryStorage(), () => {
      writes += 1;
    });
    await s.listMovements('2026-03');
    await s.getMovement(1);
    await s.setSetting('a', 'b');
    await s.getSetting('a');
    await s.listPendingOperations(10);
    await s.countOperations();
    await s.acknowledgeOperation('x', 1);
    expect(writes).toBe(0);
  });

  it('does not report a write that failed, and passes the error on', async () => {
    let writes = 0;
    const s = observeWrites(new MemoryStorage(), () => {
      writes += 1;
    });
    await expect(s.addMovement({ ...input, amountCents: 0 })).rejects.toThrow(/amount/);
    await expect(s.deleteMovement(99)).rejects.toThrow(/not found/);
    expect(writes).toBe(0);
  });

  it('behaves like the storage it wraps', async () => {
    const s = observeWrites(new MemoryStorage(), () => {});
    const m = await s.addMovement(input);
    expect(await s.getMovement(m.id)).toEqual(m);
    expect(await s.listPendingOperations(10)).toHaveLength(1);
  });
});
