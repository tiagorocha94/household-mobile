import { describe, expect, it } from 'vitest';
import { summarizePending } from './pending-notice.ts';
import type { Pending } from './types.ts';

const p = (id: number, category: string, dueDate: string): Pending => ({
  id,
  recurringId: id,
  dueDate,
  category,
  amountCents: null,
  note: null,
});

describe('summarizePending', () => {
  it('is null when nothing waits', () => {
    expect(summarizePending([])).toBeNull();
  });

  it('counts them and lists each category once', () => {
    const s = summarizePending([
      p(1, 'Water', '2026-11-05'),
      p(2, 'Electricity', '2026-11-05'),
      p(3, 'Water', '2026-12-05'),
    ]);
    expect(s).toMatchObject({ count: 3, categories: ['Water', 'Electricity'], dueDate: null });
  });

  it('gives the due date when they all share it', () => {
    expect(
      summarizePending([p(1, 'Water', '2026-11-05'), p(2, 'Gas', '2026-11-05')])?.dueDate,
    ).toBe('2026-11-05');
  });
});
