import { expect, test } from '@playwright/test';
import { addMovement, menuTo, openApp, pageText } from './helpers.ts';

test.describe('categories', () => {
  test.beforeEach(async ({ page }) => openApp(page));

  test('lists the real categories in an Expenses and an Incomes tab, limits only on expenses', async ({
    page,
  }) => {
    await menuTo(page, 'Categories');
    await expect(page.getByRole('tab', { name: 'Expenses' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('switch')).toHaveCount(18);
    await expect(page.getByRole('button', { name: /monthly limit/ })).toHaveCount(18);
    await expect(page.getByRole('switch', { name: 'Salary on' })).toHaveCount(0);

    await page.getByRole('tab', { name: 'Incomes' }).click();
    await expect(page.getByRole('switch')).toHaveCount(6);
    await expect(page.getByRole('button', { name: /monthly limit/ })).toHaveCount(0);
    await expect(page.getByRole('switch', { name: 'Salary on' })).toBeChecked();
  });

  test('a switched-off category moves to the bottom of its tab, and the add form keeps the order', async ({
    page,
  }) => {
    await menuTo(page, 'Categories');
    const names = page.getByRole('switch');
    // Restaurant is first in the fixed list.
    await expect(names.first()).toHaveAccessibleName('Restaurant on');
    await page.getByRole('switch', { name: 'Restaurant on' }).uncheck();
    await expect(names.first()).toHaveAccessibleName('Mortgage on');
    await expect(names.last()).toHaveAccessibleName('Restaurant on');
    await expect(names.last()).not.toBeChecked();

    await menuTo(page, 'Overview');
    await page.getByRole('button', { name: 'Add expense' }).click();
    await expect(page.getByRole('radio').first()).toHaveAccessibleName('Mortgage');
  });

  test('a switched-off category leaves the add form, and comes back', async ({ page }) => {
    await menuTo(page, 'Categories');
    await page.getByRole('switch', { name: 'Mortgage on' }).uncheck();
    await menuTo(page, 'Overview');
    await page.getByRole('button', { name: 'Add expense' }).click();
    await expect(page.getByRole('radio')).toHaveCount(17);
    await expect(page.getByRole('radio', { name: 'Mortgage', exact: true })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Income' }).click();
    await expect(page.getByRole('radio')).toHaveCount(6);

    await page.getByRole('button', { name: 'Back' }).click();
    await menuTo(page, 'Categories');
    await expect(page.getByRole('switch', { name: 'Mortgage on' })).not.toBeChecked();
    await page.getByRole('switch', { name: 'Mortgage on' }).check();
    await menuTo(page, 'Overview');
    await page.getByRole('button', { name: 'Add expense' }).click();
    await expect(page.getByRole('radio')).toHaveCount(18);
  });

  test('reorders categories by dragging the handle, and the add form follows', async ({ page }) => {
    await menuTo(page, 'Categories');
    await page.getByRole('button', { name: 'Reorder' }).click();
    // Limits and switches are hidden while reordering.
    await expect(page.getByRole('switch')).toHaveCount(0);

    const handle = (name: string) => page.getByRole('button', { name: `${name}: move up or down` });
    const first = await handle('Restaurant').boundingBox();
    const target = await handle('Water').boundingBox(); // the fifth row
    expect(first && target).toBeTruthy();
    await page.mouse.move(first!.x + first!.width / 2, first!.y + first!.height / 2);
    await page.mouse.down();
    await page.mouse.move(target!.x + target!.width / 2, target!.y + target!.height + 4, {
      steps: 8,
    });
    await page.mouse.up();

    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('switch').first()).toHaveAccessibleName('Mortgage on');

    await menuTo(page, 'Overview');
    await page.getByRole('button', { name: 'Add expense' }).click();
    await expect(page.getByRole('radio').first()).toHaveAccessibleName('Mortgage');
  });

  test('moves a category with the arrow keys, within its own type', async ({ page }) => {
    await menuTo(page, 'Categories');
    await page.getByRole('tab', { name: 'Incomes' }).click();
    await page.getByRole('button', { name: 'Reorder' }).click();
    const labels = () =>
      page
        .getByRole('button', { name: /: move up or down$/ })
        .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    const before = await labels();
    const last = before[before.length - 1]!;
    await page.getByRole('button', { name: last }).focus();
    await page.keyboard.press('ArrowUp');
    const after = await labels();
    expect(after[after.length - 2]).toBe(last);
    expect(after).toHaveLength(before.length);
    // The expenses tab was not touched.
    await page.getByRole('tab', { name: 'Expenses' }).click();
    await expect(page.getByRole('button', { name: 'Restaurant: move up or down' })).toBeVisible();
  });

  test('a limit shows progress on the category line, and says when it is exceeded', async ({
    page,
  }) => {
    await menuTo(page, 'Categories');
    // Each category shows its limit on its line; tapping it opens the field.
    const groceries = page.getByRole('button', { name: /^Groceries: monthly limit/ });
    await expect(groceries).toContainText('No limit');
    await groceries.click();
    const limit = page.getByLabel('Monthly limit (optional)');
    await limit.fill('abc');
    await limit.blur();
    await expect(page.getByText('Use digits only, for example 12,50.')).toBeVisible();
    await limit.fill('100');
    await limit.blur();
    await expect(limit).toHaveCount(0);
    await expect(groceries).toContainText('100,00 €');

    await menuTo(page, 'Overview');
    const totals = page.getByRole('region', { name: 'Expenses by category' });
    await expect(totals).toContainText('Groceries');
    await expect(totals).toContainText('Limit 100,00 €');
    await expect(totals).toContainText('0 %');

    await addMovement(page, { category: 'Groceries', amount: '120', date: '2026-03-03' });
    await expect(totals).toContainText('Over the limit by 20,00 €');
    // The bar marks where the limit was; before the limit is passed it has no tick.
    await expect(totals.locator('.tick')).toHaveCount(1);
    expect(await pageText(page)).not.toContain('Monthly limits');
  });

  test('keeps the movements of a category that was switched off', async ({ page }) => {
    await addMovement(page, { category: 'Mortgage', amount: '500', date: '2026-03-02' });
    await menuTo(page, 'Categories');
    await page.getByRole('switch', { name: 'Mortgage on' }).uncheck();
    await menuTo(page, 'Movements');
    await expect(page.getByRole('button', { name: /Mortgage.*500,00 €/ })).toBeVisible();
    await page.getByRole('button', { name: /Mortgage/ }).click();
    // Editing it still shows its own category, picked.
    await expect(page.getByRole('radio', { name: 'Mortgage', exact: true })).toBeChecked();
  });
});
