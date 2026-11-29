import { expect, test } from '@playwright/test';
import { addMovement, openApp } from './helpers.ts';

test.describe('first launch', () => {
  test('opens straight on the home screen, with no name until a server is connected', async ({
    page,
  }) => {
    await openApp(page);
    await expect(page.getByLabel('Your name')).toHaveCount(0);
    await expect(page.locator('.who')).toHaveCount(0);
  });

  test('starts on an empty month with the expenses tab', async ({ page }) => {
    await openApp(page);
    await expect(page.getByRole('tab', { name: 'Expenses' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('heading', { name: 'No expenses this month yet' })).toBeVisible();
  });

  test('an empty month says what to do next, with one add button', async ({ page }) => {
    await openApp(page);
    const empty = page.getByTestId('empty-state');
    await expect(empty).toContainText('Add each expense as it happens');
    // The button of the empty state is the only "Add expense" on the screen.
    await expect(page.getByRole('button', { name: 'Add expense' })).toHaveCount(1);
    await expect(empty.getByRole('button', { name: 'Add expense' })).toBeVisible();

    await page.getByRole('tab', { name: 'Incomes' }).click();
    await expect(page.getByRole('heading', { name: 'No incomes this month yet' })).toBeVisible();
    await expect(empty.getByRole('button', { name: 'Add income' })).toBeVisible();

    // From the empty state to the form.
    await empty.getByRole('button', { name: 'Add income' }).click();
    await expect(page.getByRole('heading', { name: 'Add movement' })).toBeVisible();
  });

  test('once there is a movement the empty state gives way to the floating button', async ({
    page,
  }) => {
    await openApp(page);
    await addMovement(page, { category: 'Groceries', amount: '12,50', date: '2026-06-10' });
    await expect(page.getByTestId('empty-state')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add expense' })).toBeVisible();
  });
});
