import { expect, test } from '@playwright/test';
import { addMovement, openApp } from './helpers.ts';

// The test clock is 15 June 2026.
test.describe('month arrows', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page);
  });

  test('without movements stop at the month before and the month after the current one', async ({
    page,
  }) => {
    const previous = page.getByRole('button', { name: 'Previous month' });
    const next = page.getByRole('button', { name: 'Next month' });
    await expect(page.getByRole('heading', { name: 'June 2026' })).toBeVisible();
    await previous.click();
    await expect(page.getByRole('heading', { name: 'May 2026' })).toBeVisible();
    await expect(previous).toBeDisabled();
    await next.click();
    await next.click();
    await expect(page.getByRole('heading', { name: 'July 2026' })).toBeVisible();
    await expect(next).toBeDisabled();
  });

  test('go one month before the oldest movement', async ({ page }) => {
    await addMovement(page, { category: 'Groceries', amount: '10', date: '2026-03-10' });
    await expect(page.getByRole('heading', { name: 'March 2026' })).toBeVisible();
    const previous = page.getByRole('button', { name: 'Previous month' });
    await previous.click();
    await expect(page.getByRole('heading', { name: 'February 2026' })).toBeVisible();
    await expect(previous).toBeDisabled();
  });

  test('go one month after the last movement, even in the future', async ({ page }) => {
    await addMovement(page, { category: 'Groceries', amount: '10', date: '2026-09-10' });
    await expect(page.getByRole('heading', { name: 'September 2026' })).toBeVisible();
    const next = page.getByRole('button', { name: 'Next month' });
    await next.click();
    await expect(page.getByRole('heading', { name: 'October 2026' })).toBeVisible();
    await expect(next).toBeDisabled();
  });
});
