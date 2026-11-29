import { registerPlugin } from '@capacitor/core';

interface NotificationPermissionResult {
  granted: boolean;
}

interface CashflowNotificationsPlugin {
  requestPermission(): Promise<NotificationPermissionResult>;
  showAutomaticMovementsNotification(options: {
    date: string;
    count: number;
    title: string;
    body: string;
  }): Promise<void>;
  syncPendingNotifications(options: {
    enabled: boolean;
    title: string;
    body: string;
    recurring: Array<{
      id: number;
      frequency: 'monthly' | 'yearly';
      startDate: string;
      nextDue: string;
      endDate: string | null;
    }>;
  }): Promise<void>;
  /** Reminders for one day each, about noon; the list replaces the one sent before. */
  syncDatedReminders(options: {
    enabled: boolean;
    reminders: Array<{ key: string; date: string; title: string; body: string; url: string }>;
  }): Promise<void>;
  syncMonthEndNotification(options: {
    enabled: boolean;
    title: string;
    body: string;
  }): Promise<void>;
}

export const CashflowNotifications =
  registerPlugin<CashflowNotificationsPlugin>('CashflowNotifications');
