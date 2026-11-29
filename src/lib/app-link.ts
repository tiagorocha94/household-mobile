import { automaticMovementsDateFromNotificationUrl } from './notifications/automatic-link.ts';
import type { ReminderTarget } from './notifications/detail-reminders.ts';
import {
  pendingTargetFromNotificationUrl,
  type PendingNotificationTarget,
} from './notifications/pending-link.ts';
import { reminderTargetFromUrl } from './notifications/reminder-link.ts';
import type { Direction } from './types.ts';
import { widgetActionFromUrl, widgetOpensGoals } from './widget-action.ts';

/** What a link that opened the app (a notification or a widget) asks for. */
export type AppLink =
  | { kind: 'pending'; target: PendingNotificationTarget }
  | { kind: 'automatic'; date: string }
  | { kind: 'reminder'; target: ReminderTarget }
  | { kind: 'widget'; direction: Direction | null; goals: boolean }
  | { kind: 'none' };

/**
 * Reads a `cashflow://` link. The first kind that matches wins; a link that is none of them asks
 * for nothing.
 */
export function parseAppLink(url: string): AppLink {
  const target = pendingTargetFromNotificationUrl(url);
  if (target !== null) return { kind: 'pending', target };
  const date = automaticMovementsDateFromNotificationUrl(url);
  if (date !== null) return { kind: 'automatic', date };
  const reminder = reminderTargetFromUrl(url);
  if (reminder !== null) return { kind: 'reminder', target: reminder };
  const direction = widgetActionFromUrl(url);
  const goals = widgetOpensGoals(url);
  if (direction === null && !goals) return { kind: 'none' };
  return { kind: 'widget', direction, goals };
}
