import type { Pending, Recurring } from '../types.ts';

export interface PendingNotificationSchedule {
  id: number;
  frequency: 'monthly' | 'yearly';
  startDate: string;
  nextDue: string;
  endDate: string | null;
}

/** Upcoming due dates and today's already-created pending occurrences. */
export function pendingNotificationSchedules(
  recurring: readonly Recurring[],
  pending: readonly Pending[],
  today: string,
): PendingNotificationSchedule[] {
  const byId = new Map(recurring.map((item) => [item.id, item]));
  const reminders = new Map<string, PendingNotificationSchedule>();
  for (const item of recurring) {
    if (
      !item.active ||
      item.auto ||
      item.nextDue < today ||
      (item.endDate !== null && item.nextDue > item.endDate)
    )
      continue;
    reminders.set(`${item.id}:${item.nextDue}`, {
      id: item.id,
      frequency: item.frequency,
      startDate: item.startDate,
      nextDue: item.nextDue,
      endDate: item.endDate,
    });
  }
  for (const pendingItem of pending) {
    if (pendingItem.dueDate !== today) continue;
    const item = byId.get(pendingItem.recurringId);
    if (!item) continue;
    reminders.set(`${item.id}:${pendingItem.dueDate}`, {
      id: item.id,
      frequency: item.frequency,
      startDate: item.startDate,
      nextDue: pendingItem.dueDate,
      endDate: item.endDate,
    });
  }
  return [...reminders.values()];
}
