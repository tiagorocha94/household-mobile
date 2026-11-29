import { describe, expect, it } from 'vitest';
import type { Pending, Recurring } from '../types.ts';
import { pendingNotificationSchedules } from './pending-schedules.ts';

const recurring = (overrides: Partial<Recurring> = {}): Recurring => ({
  id: 1,
  category: 'Rent',
  amountCents: null,
  note: null,
  frequency: 'monthly',
  startDate: '2026-01-15',
  nextDue: '2026-11-15',
  endDate: null,
  active: true,
  auto: false,
  ...overrides,
});

const pending = (overrides: Partial<Pending> = {}): Pending => ({
  id: 10,
  recurringId: 1,
  dueDate: '2026-11-05',
  category: 'Rent',
  amountCents: null,
  note: null,
  ...overrides,
});

describe('pendingNotificationSchedules', () => {
  it('schedules the next due date for active, manual recurring movements', () => {
    expect(
      pendingNotificationSchedules(
        [
          recurring(),
          recurring({ id: 2, nextDue: '2026-11-20' }),
          recurring({ id: 3, auto: true }),
          recurring({ id: 4, active: false }),
          recurring({ id: 5, nextDue: '2026-11-15', endDate: '2026-11-01' }),
        ],
        [],
        '2026-11-05',
      ),
    ).toEqual([
      {
        id: 1,
        frequency: 'monthly',
        startDate: '2026-01-15',
        nextDue: '2026-11-15',
        endDate: null,
      },
      {
        id: 2,
        frequency: 'monthly',
        startDate: '2026-01-15',
        nextDue: '2026-11-20',
        endDate: null,
      },
    ]);
  });

  it('includes a due-today pending item alongside the next future occurrence', () => {
    expect(
      pendingNotificationSchedules(
        [recurring({ nextDue: '2026-12-05' })],
        [pending()],
        '2026-11-05',
      ),
    ).toEqual([
      {
        id: 1,
        frequency: 'monthly',
        startDate: '2026-01-15',
        nextDue: '2026-12-05',
        endDate: null,
      },
      {
        id: 1,
        frequency: 'monthly',
        startDate: '2026-01-15',
        nextDue: '2026-11-05',
        endDate: null,
      },
    ]);
  });

  it('does not replay past dates or include unrelated pending items', () => {
    expect(
      pendingNotificationSchedules(
        [recurring({ nextDue: '2026-11-04' })],
        [pending({ dueDate: '2026-11-04' }), pending({ id: 11, dueDate: '2026-11-06' })],
        '2026-11-05',
      ),
    ).toEqual([]);
  });
});
