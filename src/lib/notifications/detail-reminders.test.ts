import { describe, expect, it } from 'vitest';
import type { MovementDetail } from '../movement-detail.ts';
import type { SavedMovement } from '../storage/types.ts';
import { NO_REMINDER_STATE, detailRemindersFor } from './detail-reminders.ts';

// Instants at noon UTC, so the local day is the same in any time zone the tests may run in.
const at = (day: string) => `${day}T12:00:00.000Z`;

const save = (
  id: number,
  category: string,
  amountCents: number,
  savedDay: string,
  detail?: MovementDetail,
): SavedMovement => ({
  movement: {
    id,
    date: savedDay,
    category,
    amountCents,
    note: null,
    ...(detail ? { detail } : {}),
  },
  savedAt: at(savedDay),
});

const savings = (valueCents: number | null): MovementDetail => ({
  kind: 'savings',
  accountId: 1,
  valueCents,
});

describe('the summary of details missing', () => {
  it('comes 3 days after the oldest movement with details missing, linking to its month', () => {
    const saves = [save(1, 'Savings', 5000, '2026-11-10'), save(2, 'Savings', 3000, '2026-11-12')];
    const { reminders, state } = detailRemindersFor(saves, '2026-11-11', NO_REMINDER_STATE);
    expect(reminders).toEqual([
      { key: 'details', date: '2026-11-13', target: { kind: 'details', month: '2026-11' } },
    ]);
    expect(state.lastDetailsDate).toBe('2026-11-13');
  });

  it('is not asked for movements that need nothing or are complete', () => {
    const saves = [
      save(1, 'Groceries', 1000, '2026-11-10'),
      save(2, 'Savings', 3000, '2026-11-10', savings(null)),
    ];
    expect(detailRemindersFor(saves, '2026-11-11', NO_REMINDER_STATE).reminders).toEqual([
      expect.objectContaining({ key: 'snapshot-2' }),
    ]);
  });

  it('stays on its date while that is still to come, however often it is worked out', () => {
    const saves = [save(1, 'Savings', 5000, '2026-11-10')];
    const first = detailRemindersFor(saves, '2026-11-11', NO_REMINDER_STATE);
    const again = detailRemindersFor(saves, '2026-11-12', first.state);
    expect(again.reminders[0].date).toBe('2026-11-13');
  });

  it('comes again 3 days after the last one was due, and not earlier than tomorrow', () => {
    const saves = [save(1, 'Savings', 5000, '2026-11-01')];
    // Due 2026-11-04 and not acted on: taken as sent that day, so the next is 11-07.
    const first = detailRemindersFor(saves, '2026-11-02', NO_REMINDER_STATE);
    expect(first.reminders[0].date).toBe('2026-11-04');
    const next = detailRemindersFor(saves, '2026-11-05', first.state);
    expect(next.reminders[0].date).toBe('2026-11-07');
    // A long absence: nothing is replayed, the next one is tomorrow.
    const late = detailRemindersFor(saves, '2026-11-20', next.state);
    expect(late.reminders[0].date).toBe('2026-11-21');
  });

  it('is forgotten once nothing is missing, and a later one starts afresh', () => {
    const missing = [save(1, 'Savings', 5000, '2026-11-10')];
    const first = detailRemindersFor(missing, '2026-11-11', NO_REMINDER_STATE);
    const done = detailRemindersFor([], '2026-11-11', first.state);
    expect(done.reminders).toEqual([]);
    expect(done.state.lastDetailsDate).toBeNull();
  });
});

describe('the reminder for a value now', () => {
  it('comes 5 days after a savings deposit saved without one, linking to the movement', () => {
    const saves = [save(7, 'Savings', 5000, '2026-11-10', savings(null))];
    expect(detailRemindersFor(saves, '2026-11-11', NO_REMINDER_STATE).reminders).toEqual([
      { key: 'snapshot-7', date: '2026-11-15', target: { kind: 'snapshot', movementId: 7 } },
    ]);
  });

  it('is not asked once the value is there, or for a credit payment', () => {
    const saves = [
      save(1, 'Savings', 5000, '2026-11-10', savings(120000)),
      save(2, 'Mortgage', 30000, '2026-11-10', {
        kind: 'credit',
        creditId: 1,
        principalCents: 25000,
        interestCents: 5000,
        extraordinary: false,
      }),
    ];
    expect(detailRemindersFor(saves, '2026-11-11', NO_REMINDER_STATE).reminders).toEqual([]);
  });

  it('is asked for an investment with a line that has no value', () => {
    const lines = [
      { instrumentId: 1, amountCents: 3000, valueCents: 50000 },
      { instrumentId: 2, amountCents: 2000, valueCents: null },
    ];
    const saves = [
      save(3, 'Investments', 5000, '2026-11-10', { kind: 'investments', accountId: 1, lines }),
    ];
    expect(detailRemindersFor(saves, '2026-11-11', NO_REMINDER_STATE).reminders).toEqual([
      expect.objectContaining({ key: 'snapshot-3', date: '2026-11-15' }),
    ]);
  });

  it('is not replayed once its day passed', () => {
    const saves = [save(7, 'Savings', 5000, '2026-11-01', savings(null))];
    expect(detailRemindersFor(saves, '2026-11-20', NO_REMINDER_STATE).reminders).toEqual([]);
  });

  it('schedules the soonest ten', () => {
    const saves = Array.from({ length: 12 }, (_, i) =>
      save(i + 1, 'Savings', 100, `2026-11-${String(10 + i).padStart(2, '0')}`, savings(null)),
    );
    const { reminders } = detailRemindersFor(saves, '2026-11-10', NO_REMINDER_STATE);
    expect(reminders.map((r) => r.key)).toEqual(
      Array.from({ length: 10 }, (_, i) => `snapshot-${i + 1}`),
    );
  });
});
