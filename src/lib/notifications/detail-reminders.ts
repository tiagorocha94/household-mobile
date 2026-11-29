// The reminders about where money went: a summary while some movements have details missing, and
// one per deposit that never got the value of the account now. Pure: the phone's side only
// schedules what this returns. The texts never name an amount, a category or an account.
import { addDays, localDay } from '../date.ts';
import { detailState } from '../movement-detail.ts';
import type { SavedMovement } from '../storage/types.ts';

/** Days after the oldest movement with details missing, and between two such reminders. */
export const MISSING_AFTER_DAYS = 3;
/** Days after a deposit was saved without the value of the account now. */
export const SNAPSHOT_AFTER_DAYS = 5;
/** How far back saved movements are looked at. */
export const LOOK_BACK_DAYS = 60;
/** The most snapshot reminders scheduled at once. */
export const MAX_SNAPSHOT_REMINDERS = 10;

export type ReminderTarget =
  { kind: 'details'; month: string } | { kind: 'snapshot'; movementId: number };

export interface DatedReminder {
  /** Stable across calls, so the phone can tell a reminder it has from a new one. */
  key: string;
  date: string;
  target: ReminderTarget;
}

/** What is remembered between calls: when the summary was last due (it is then taken as sent). */
export interface ReminderState {
  lastDetailsDate: string | null;
}

export const NO_REMINDER_STATE: ReminderState = { lastDetailsDate: null };

export function detailRemindersFor(
  saves: readonly SavedMovement[],
  today: string,
  state: ReminderState,
): { reminders: DatedReminder[]; state: ReminderState } {
  const reminders: DatedReminder[] = [];
  let lastDetailsDate = state.lastDetailsDate;

  const missing = saves.filter(
    ({ movement: m }) => detailState(m.category, m.amountCents, m.detail ?? null) === 'missing',
  );
  if (missing.length > 0) {
    // Oldest first: the list is sorted by the instant it was saved.
    const oldest = missing[0];
    const base = addDays(localDay(oldest.savedAt), MISSING_AFTER_DAYS);
    let date: string;
    if (lastDetailsDate !== null && lastDetailsDate >= today) {
      // Already scheduled and not yet due: it stays.
      date = lastDetailsDate;
    } else {
      // The last one was due and passed (taken as sent): the next is 3 days later at the earliest.
      const afterLast =
        lastDetailsDate === null ? base : addDays(lastDetailsDate, MISSING_AFTER_DAYS);
      date = base > afterLast ? base : afterLast;
      // A date that already passed means the person did not act: remind again tomorrow.
      if (date < today) date = addDays(today, 1);
    }
    reminders.push({
      key: 'details',
      date,
      target: { kind: 'details', month: oldest.movement.date.slice(0, 7) },
    });
    lastDetailsDate = date;
  }

  // A summary that was scheduled but is no longer needed is forgotten; one that came due stays.
  else if (lastDetailsDate !== null && lastDetailsDate >= today) lastDetailsDate = null;

  const snapshots: DatedReminder[] = [];
  for (const { movement: m, savedAt } of saves) {
    const d = m.detail;
    const lacksValue =
      d?.kind === 'savings'
        ? d.valueCents === null
        : d?.kind === 'investments'
          ? d.lines.some((l) => l.amountCents > 0 && l.valueCents === null)
          : false;
    if (!lacksValue) continue;
    const date = addDays(localDay(savedAt), SNAPSHOT_AFTER_DAYS);
    // One that passed is not replayed.
    if (date < today) continue;
    snapshots.push({
      key: `snapshot-${m.id}`,
      date,
      target: { kind: 'snapshot', movementId: m.id },
    });
  }
  snapshots.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  reminders.push(...snapshots.slice(0, MAX_SNAPSHOT_REMINDERS));

  return { reminders, state: { lastDetailsDate } };
}
