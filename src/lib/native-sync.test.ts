import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({ value: true }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native.value } }));
const bridges = vi.hoisted(() => ({
  notifications: {
    syncMonthEndNotification: vi.fn(),
    syncPendingNotifications: vi.fn(),
    showAutomaticMovementsNotification: vi.fn(),
  },
  widget: { setAppearance: vi.fn(), setTotals: vi.fn() },
}));
vi.mock('./notifications/bridge.ts', () => ({ CashflowNotifications: bridges.notifications }));
vi.mock('./widget-bridge.ts', () => ({ CashflowWidget: bridges.widget }));

import {
  createWidgetTotalsSync,
  notifyAutomaticMovements,
  syncMonthEndNotification,
  syncPendingNotifications,
  syncWidgetAppearance,
} from './native-sync.ts';
import { currentMonth } from './date.ts';
import { MemoryStorage } from './storage/memory.ts';
import type { Movement } from './types.ts';

const movement = (date: string): Movement =>
  ({
    id: 1,
    date,
    category: 'Groceries',
    amountCents: 500,
    note: null,
    recurringId: 1,
  }) as Movement;

beforeEach(() => {
  native.value = true;
  vi.restoreAllMocks();
  for (const fn of [...Object.values(bridges.notifications), ...Object.values(bridges.widget)]) {
    fn.mockReset().mockResolvedValue(undefined);
  }
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('in a browser', () => {
  it('tells the phone nothing', async () => {
    native.value = false;
    syncMonthEndNotification(true);
    await syncPendingNotifications(new MemoryStorage(), true);
    await notifyAutomaticMovements([movement('2026-03-05')], true);
    syncWidgetAppearance({ accent: 'green', locale: 'en', theme: 'system' });
    await createWidgetTotalsSync()(new MemoryStorage(), false);
    for (const fn of [...Object.values(bridges.notifications), ...Object.values(bridges.widget)]) {
      expect(fn).not.toHaveBeenCalled();
    }
  });
});

describe('on the phone', () => {
  it('syncs the month-end reminder and only logs a failure', async () => {
    syncMonthEndNotification(true);
    expect(bridges.notifications.syncMonthEndNotification).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true }),
    );
    bridges.notifications.syncMonthEndNotification.mockRejectedValueOnce(new Error('x'));
    syncMonthEndNotification(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(console.error).toHaveBeenCalled();
  });

  it('sends no pending reminders when notifications are off', async () => {
    await syncPendingNotifications(new MemoryStorage(), false);
    expect(bridges.notifications.syncPendingNotifications).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false, recurring: [] }),
    );
  });

  it('shows one notice per date of automatic movements, only when enabled', async () => {
    await notifyAutomaticMovements([movement('2026-03-05')], false);
    expect(bridges.notifications.showAutomaticMovementsNotification).not.toHaveBeenCalled();

    await notifyAutomaticMovements(
      [movement('2026-03-05'), movement('2026-03-05'), movement('2026-03-06')],
      true,
    );
    const calls = bridges.notifications.showAutomaticMovementsNotification.mock.calls;
    expect(calls.map(([o]) => [o.date, o.count])).toEqual([
      ['2026-03-05', 2],
      ['2026-03-06', 1],
    ]);
  });

  it('passes the appearance to the widget', () => {
    syncWidgetAppearance({ accent: 'blue', locale: 'pt', theme: 'dark' });
    expect(bridges.widget.setAppearance).toHaveBeenCalledWith(
      expect.objectContaining({ accent: 'blue', language: 'pt', theme: 'dark' }),
    );
  });

  it('sends the totals of the month, hidden when asked', async () => {
    const storage = new MemoryStorage();
    await storage.addMovement({
      date: `${currentMonth()}-01`,
      category: 'Groceries',
      amountCents: 1000,
      note: null,
    });
    const sync = createWidgetTotalsSync();
    await sync(storage, false);
    const shown = bridges.widget.setTotals.mock.calls[0]![0];
    expect(shown.expense).toContain('10');
    expect(shown.month).toBe(currentMonth());

    await sync(storage, true);
    const hidden = bridges.widget.setTotals.mock.calls[1]![0];
    expect(hidden.expense).not.toContain('10');
  });

  it('a newer request makes an older one that is still reading give up', async () => {
    const storage = new MemoryStorage();
    const sync = createWidgetTotalsSync();
    const older = sync(storage, false);
    const newer = sync(storage, false);
    await Promise.all([older, newer]);
    expect(bridges.widget.setTotals).toHaveBeenCalledTimes(1);
  });
});
