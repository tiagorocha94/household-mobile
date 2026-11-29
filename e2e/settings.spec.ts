import { expect, test } from '@playwright/test';
import { menuTo, openApp } from './helpers.ts';

test.describe('settings', () => {
  test('offers no notification switch in a browser, only on the phone', async ({ page }) => {
    await openApp(page);
    await menuTo(page, 'Settings');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    // Local reminders are an Android feature: a browser has no alarms to schedule.
    await expect(page.getByRole('heading', { name: 'Notifications' })).toHaveCount(0);
    await expect(page.getByRole('switch', { name: /notifications/i })).toHaveCount(0);
    // The neighbouring settings are still there.
    await expect(page.getByRole('switch', { name: /hide amounts/i })).toBeVisible();
  });
});
