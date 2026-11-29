// What the app tells the phone: the month-end and pending reminders, the notice for
// automatic movements, and the home-screen widget. Everything here does nothing in a
// browser, and a failure is only logged: the phone's side never stops the app.
import { Capacitor } from '@capacitor/core';
import type { AccentChoice } from './accent.ts';
import { CATEGORIES } from './categories.ts';
import { compareMonths } from './compare.ts';
import { currentMonth, formatDayLong, previousMonth, today } from './date.ts';
import { t, type Locale } from './i18n/index.ts';
import { groupAutomaticMovementsByDate } from './notifications/automatic-groups.ts';
import { CashflowNotifications } from './notifications/bridge.ts';
import {
  LOOK_BACK_DAYS,
  NO_REMINDER_STATE,
  detailRemindersFor,
  type ReminderState,
} from './notifications/detail-reminders.ts';
import { reminderUrl } from './notifications/reminder-link.ts';
import { pendingNotificationSchedules } from './notifications/pending-schedules.ts';
import type { Storage } from './storage/types.ts';
import type { ThemeChoice } from './theme.ts';
import type { Movement } from './types.ts';
import { buildMonthView } from './view.ts';
import { CashflowWidget } from './widget-bridge.ts';
import { loadGoalsCache } from './goals-load.ts';
import { buildWidgetGoals } from './widget-goals.ts';
import { buildWidgetAccount } from './widget-account.ts';
import type { BalanceSnapshot } from './balance-load.ts';
import type { UnsentEffect } from './account-balance.ts';
import { formatWidgetTotals, widgetComparison } from './widget-totals.ts';

export function syncMonthEndNotification(enabled: boolean): void {
  if (!Capacitor.isNativePlatform()) return;
  void CashflowNotifications.syncMonthEndNotification({
    enabled,
    title: t('notifications.monthEndTitle'),
    body: t('notifications.monthEndBody'),
  }).catch((error: unknown) => {
    console.error('Could not synchronize the month-end notification.', error);
  });
}

export async function syncPendingNotifications(storage: Storage, enabled: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const reminders = enabled
      ? pendingNotificationSchedules(
          await storage.listRecurring(),
          await storage.listPending(),
          today(),
        )
      : [];
    await CashflowNotifications.syncPendingNotifications({
      enabled,
      title: t('notifications.pendingTitle'),
      body: t('notifications.pendingBody'),
      recurring: reminders,
    });
  } catch (error) {
    console.error('Could not synchronize pending movement notifications.', error);
  }
  await syncDetailReminders(storage, enabled);
}

const REMINDER_STATE_KEY = 'notifications.detailReminders';

/**
 * Tells the phone about the reminders for where money went: the summary while details are
 * missing, and a value now asked for after a deposit. Their dates come from when the movements
 * were saved, so they do not move when the screen is opened again.
 */
export async function syncDetailReminders(storage: Storage, enabled: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    let reminders: ReturnType<typeof detailRemindersFor>['reminders'] = [];
    if (enabled) {
      const since = new Date(Date.now() - LOOK_BACK_DAYS * 86_400_000).toISOString();
      const kept = await storage.getSetting(REMINDER_STATE_KEY);
      const before: ReminderState = kept ? (JSON.parse(kept) as ReminderState) : NO_REMINDER_STATE;
      const result = detailRemindersFor(await storage.listSavedSince(since), today(), before);
      reminders = result.reminders;
      if (result.state.lastDetailsDate !== before.lastDetailsDate) {
        await storage.setSetting(REMINDER_STATE_KEY, JSON.stringify(result.state));
      }
    }
    await CashflowNotifications.syncDatedReminders({
      enabled,
      reminders: reminders.map((r) => ({
        key: r.key,
        date: r.date,
        title: t(
          r.target.kind === 'details'
            ? 'notifications.detailsTitle'
            : 'notifications.snapshotTitle',
        ),
        body: t(
          r.target.kind === 'details' ? 'notifications.detailsBody' : 'notifications.snapshotBody',
        ),
        url: reminderUrl(r.target),
      })),
    });
  } catch (error) {
    console.error('Could not synchronize the reminders about where money went.', error);
  }
}

export async function notifyAutomaticMovements(
  created: readonly Movement[],
  enabled: boolean,
): Promise<void> {
  if (!Capacitor.isNativePlatform() || !enabled) return;
  for (const group of groupAutomaticMovementsByDate(created)) {
    try {
      await CashflowNotifications.showAutomaticMovementsNotification({
        date: group.date,
        count: group.count,
        title: t(
          group.count === 1 ? 'notifications.automaticTitleOne' : 'notifications.automaticTitle',
          { count: group.count },
        ),
        body: t('notifications.automaticBody', { date: formatDayLong(group.date) }),
      });
    } catch (error) {
      console.error('Could not show the automatic movement notification.', error);
    }
  }
}

export function syncWidgetAppearance(appearance: {
  accent: AccentChoice;
  locale: Locale;
  theme: ThemeChoice;
}): void {
  if (!Capacitor.isNativePlatform()) return;
  void CashflowWidget.setAppearance({
    accent: appearance.accent,
    language: appearance.locale,
    expenseLabel: t('form.expense'),
    incomeLabel: t('form.income'),
    theme: appearance.theme,
  }).catch((error: unknown) => {
    console.error('Could not update the quick-add widget appearance.', error);
  });
}

/**
 * Returns the function that sends the month's totals to the widget. A newer call
 * makes an older one that is still reading the storage give up.
 */
export function createWidgetTotalsSync(): (storage: Storage, hide: boolean) => Promise<void> {
  let latest = 0;
  return async (storage, hide) => {
    if (!Capacitor.isNativePlatform()) return;
    const request = ++latest;
    const month = currentMonth();
    const labels = {
      expenseLabel: t('tabs.expenses'),
      incomeLabel: t('tabs.incomes'),
      balanceLabel: t('home.balance'),
      hiddenLabel: t('privacy.hiddenAmount'),
    };
    try {
      const movements = await storage.listMovements(month);
      // Only for the line under the balance: if the month before cannot be read, there is no line.
      const before = await storage.listMovements(previousMonth(month)).catch(() => null);
      if (request !== latest) return;
      const totals = buildMonthView(movements, month, CATEGORIES).totals;
      const amounts = formatWidgetTotals(totals, hide, labels.hiddenLabel);
      const real = formatWidgetTotals(totals, false, labels.hiddenLabel);
      const comparisonReal = widgetComparison(
        before === null ? null : compareMonths(movements, before, month, CATEGORIES),
        false,
      );
      const { hiddenLabel, ...widgetLabels } = labels;
      void hiddenLabel;
      await CashflowWidget.setTotals({
        month,
        ...widgetLabels,
        ...amounts,
        comparison: hide ? '' : comparisonReal,
        hidden: hide,
        expenseReal: real.expense,
        incomeReal: real.income,
        balanceReal: real.balance,
        balanceSignReal: real.balanceSign,
        comparisonReal,
        expenseActionDescription: t('widget.actionDescription', {
          action: t('home.addExpense'),
          amount: amounts.expense,
        }),
        incomeActionDescription: t('widget.actionDescription', {
          action: t('home.addIncome'),
          amount: amounts.income,
        }),
      });
    } catch (error) {
      if (request === latest) console.error('Could not update the monthly totals widget.', error);
    }
  };
}

/**
 * Returns the function that sends the last goals read to the Goals widgets, from what the
 * app kept on the phone (so it works offline, and sends "nothing yet" once disconnected).
 * A newer call makes an older one that is still reading give up.
 */
export function createWidgetGoalsSync(): (storage: Storage, hide: boolean) => Promise<void> {
  let latest = 0;
  return async (storage, hide) => {
    if (!Capacitor.isNativePlatform()) return;
    const request = ++latest;
    try {
      const snapshot = await loadGoalsCache(storage);
      if (request !== latest) return;
      const goals = buildWidgetGoals(snapshot, hide, currentMonth());
      await CashflowWidget.setGoals({ payload: JSON.stringify(goals) });
    } catch (error) {
      if (request === latest) console.error('Could not update the Goals widgets.', error);
    }
  };
}

/** Sends the account balance to the "In my account" widget. Does nothing in a browser. */
export async function syncWidgetAccount(
  snapshot: BalanceSnapshot | null,
  unsent: UnsentEffect,
  hide: boolean,
  connected: boolean,
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const account = buildWidgetAccount(snapshot, unsent, hide, connected);
    await CashflowWidget.setAccount({ payload: JSON.stringify(account) });
  } catch (error) {
    console.error('Could not update the account widget.', error);
  }
}
