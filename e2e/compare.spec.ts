import { expect, test } from '@playwright/test';
import { addMovement, firstOfMonth, menuTo, openApp } from './helpers.ts';

test.describe('overview compared with the previous month', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page);
    await addMovement(page, { category: 'Groceries', amount: '100', date: firstOfMonth(1) });
    await addMovement(page, { category: 'Restaurant', amount: '40', date: firstOfMonth(1) });
    await addMovement(page, { category: 'Groceries', amount: '150', date: firstOfMonth(0) });
    await addMovement(page, { category: 'Electricity', amount: '79', date: firstOfMonth(0) });
    await expect(page.getByTestId('month-balance')).toBeVisible();
  });

  test('says how the running month compares with the same days of the last one', async ({
    page,
  }) => {
    await expect(page.getByTestId('month-compare')).toContainText(/vs 1–\d+ \p{L}+/u);
    await expect(page.getByTestId('month-compare')).toContainText(
      /Expenses\s*\+\d+,\d\d.€ \(\+64 %\)/u,
    );
    const rows = page.getByRole('region', { name: 'Expenses by category' });
    await expect(rows.getByRole('button', { name: /Groceries/ })).toContainText(
      /\+50,00.€ vs 1–\d+ \p{L}+/u,
    );
    await expect(rows.getByRole('button', { name: /Electricity/ })).toContainText('new this month');
    // Spent last month and nothing this month: still listed, so the total's change adds up.
    await expect(rows.getByRole('button', { name: /Restaurant/ })).toContainText(
      /−40,00.€ vs 1–\d+ \p{L}+/u,
    );
  });

  test('shows only percentages while amounts are hidden', async ({ page }) => {
    await menuTo(page, 'Settings');
    await page.getByRole('switch', { name: 'Hide amounts' }).check();
    await menuTo(page, 'Overview');
    const rows = page.getByRole('region', { name: 'Expenses by category' });
    await expect(rows.getByRole('button', { name: /Groceries/ })).toContainText(
      /\+50 % vs 1–\d+ \p{L}+/u,
    );
    await expect(rows.getByRole('button', { name: /Groceries/ })).not.toContainText('+50,00');
    // The overview's comparison keeps only the percentage too.
    await expect(page.getByTestId('month-compare')).toContainText(/Expenses\s*\+64 %/u);
    await expect(page.getByTestId('month-compare')).not.toContainText('€');
  });

  test('a finished month is compared with the whole one before', async ({ page }) => {
    await page.getByRole('button', { name: 'Previous month' }).click();
    // Nothing the month before that: the whole month is new.
    await expect(page.getByTestId('month-compare')).toContainText(/Expenses\s*new/);
  });
});
