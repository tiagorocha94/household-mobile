import { expect, test } from '@playwright/test';
import { menuTo, openApp } from './helpers.ts';

test.describe('menu', () => {
  test.beforeEach(async ({ page }) => openApp(page));

  test('lists the pages, marks the current one and closes with Escape', async ({ page }) => {
    await page.getByRole('button', { name: 'Menu' }).click();
    const nav = page.getByRole('navigation', { name: 'Pages' });
    await expect(nav.getByRole('button')).toHaveText([
      'Overview',
      'Movements',
      'Recurring',
      'Graphs',
      'Categories',
      'Settings',
    ]);
    await expect(nav.getByRole('button', { name: 'Overview', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.keyboard.press('Escape');
    await expect(nav).toHaveCount(0);
  });

  test('reaches every page, each leaving through the menu to the home screen', async ({ page }) => {
    for (const [item, heading] of [
      ['Movements', 'Movements'],
      ['Recurring', 'Recurring'],
      ['Graphs', 'Graphs'],
      ['Categories', 'Categories'],
      ['Settings', 'Settings'],
    ] as const) {
      await menuTo(page, item);
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
      await menuTo(page, 'Overview');
      await expect(page.getByRole('heading', { name: 'Cashflow' })).toBeVisible();
    }
  });
});

test('every test runs on the same fixed day, whatever the real date is', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Add expense' }).click();
  await expect(page.getByLabel('Date')).toHaveValue('2026-06-15');
});
