import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './storage/memory.ts';
import { createRecurringRunner } from './recurring-run.ts';

const rule = {
  category: 'rent',
  amountCents: 75000,
  note: null,
  frequency: 'monthly' as const,
  startDate: '2026-09-01',
  endDate: null,
  active: true,
  auto: true,
};

describe('createRecurringRunner', () => {
  it('creates what is due, using the clock for today', async () => {
    const s = new MemoryStorage();
    await s.addRecurring(rule);
    const run = createRecurringRunner(s, () => '2026-11-01');
    expect((await run()).map((m) => m.date)).toEqual(['2026-09-01', '2026-10-01', '2026-11-01']);
    expect(await run()).toEqual([]);
  });

  it('reports a movement once when two runs overlap', async () => {
    const s = new MemoryStorage();
    await s.addRecurring(rule);
    const run = createRecurringRunner(s, () => '2026-11-01');
    const [a, b] = await Promise.all([run(), run()]);
    expect(a).toHaveLength(3);
    expect(b).toEqual([]);
    expect(await s.listMovementsBetween('2026-09', '2026-11')).toHaveLength(3);
  });

  it('can run again after a failure', async () => {
    let fail = true;
    const storage = {
      generateDueRecurring: async () => {
        if (fail) throw new Error('disk full');
        return [];
      },
    };
    const run = createRecurringRunner(storage, () => '2026-11-01');
    await expect(run()).rejects.toThrow('disk full');
    fail = false;
    expect(await run()).toEqual([]);
  });

  it('never creates anything in the future', async () => {
    const s = new MemoryStorage();
    await s.addRecurring({ ...rule, startDate: '2026-11-02' });
    expect(await createRecurringRunner(s, () => '2026-11-01')()).toEqual([]);
  });
});
