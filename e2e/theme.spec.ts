import { expect, test } from '@playwright/test';
import { menuTo, openApp } from './helpers.ts';

const background = (page: import('@playwright/test').Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test.describe('theme', () => {
  test('follows the phone: light by default, dark for a phone set to dark', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await background(page)).toBe('rgb(16, 24, 32)');
  });

  test('can be forced in Settings whatever the phone says, and back to the system', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openApp(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await menuTo(page, 'Settings');
    await expect(page.getByRole('option', { name: 'System theme (Dark)' })).toBeAttached();
    await page.getByLabel('Theme').selectOption('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await background(page)).toBe('rgb(243, 245, 247)');

    // A forced choice ignores the phone.
    await page.emulateMedia({ colorScheme: 'light' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.getByLabel('Theme').selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByLabel('Theme').selectOption('system');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });
});

test.describe('accent colour', () => {
  const accent = (page: import('@playwright/test').Page) =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent'));

  test('can be chosen in Settings, in light and dark, and is kept', async ({ page }) => {
    await openApp(page);
    expect(await accent(page)).toBe('#0f6b5c');

    await menuTo(page, 'Settings');
    await page.getByRole('radio', { name: 'Blue' }).check();
    expect(await accent(page)).toBe('#1f5fae');

    await page.getByLabel('Theme').selectOption('dark');
    expect(await accent(page)).toBe('#6cb0f2');

    await page.getByRole('radio', { name: 'Pink' }).check();
    expect(await accent(page)).toBe('#ee8fc8');
    await expect(page.getByRole('radio', { name: 'Pink' })).toBeChecked();

    await page.getByLabel('Theme').selectOption('light');
    expect(await accent(page)).toBe('#a8307f');
  });
});
