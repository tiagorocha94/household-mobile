import { expect, test } from '@playwright/test';
import { addMovement, menuTo, openApp, pageText } from './helpers.ts';

test.describe('graphs', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page);
    await addMovement(page, {
      type: 'income',
      category: 'Salary',
      amount: '2000',
      date: '2024-05-01',
    });
    await addMovement(page, {
      type: 'income',
      category: 'Salary',
      amount: '2000',
      date: '2026-07-01',
    });
    await addMovement(page, { category: 'Mortgage', amount: '2500', date: '2026-07-03' });
    await addMovement(page, {
      type: 'income',
      category: 'Salary',
      amount: '2000',
      date: '2026-08-01',
    });
    await addMovement(page, { category: 'Groceries', amount: '300', date: '2026-08-05' });
    // The graphs start at the month last shown on the home screen: August 2026.
    await menuTo(page, 'Graphs');
  });

  test('year view: the twelve months, a loss as -X in red, a profit as +X in green, even as 0', async ({
    page,
  }) => {
    await expect(page.getByRole('heading', { name: 'Graphs' })).toBeVisible();
    // It starts at the year of the month last shown on the home screen.
    await expect(page.getByRole('heading', { name: '2026', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Months' })).toHaveCount(0);
    const table = page.getByRole('table');
    await expect(table.getByRole('row')).toHaveCount(1 + 12 + 1); // header, twelve months, total

    const jul = table.getByRole('row', { name: /^Jul/ });
    await expect(jul).toContainText('-500,00 €');
    await expect(jul.getByRole('cell').last()).toHaveClass(/out/);
    const aug = table.getByRole('row', { name: /^Aug/ });
    await expect(aug).toContainText('+1 700,00 €');
    await expect(aug.getByRole('cell').last()).toHaveClass(/in/);
    const mar = table.getByRole('row', { name: /^Mar/ });
    await expect(mar.getByRole('cell').last()).toHaveText('0');
    await expect(mar.getByRole('cell').last()).not.toHaveClass(/(^|\s)(in|out)(\s|$)/);

    expect(await pageText(page)).not.toContain('Result for the period');
    await expect(table.getByRole('row', { name: /^Total/ })).toContainText('+1 200,00 €');
    await expect(
      page.getByRole('img', {
        name: /Income, expenses and balance per period.*Jul income 2.000,00.*expenses 2.500,00.*balance .500,00/,
      }),
    ).toBeVisible();
  });

  test('tapping a month marks it in the table and opens it on the overview', async ({ page }) => {
    // It starts on the month shown on the home screen: August.
    const table = page.getByRole('table');
    await expect(table.getByRole('row', { name: /^Aug/ })).toHaveClass(/marked/);
    await expect(page.getByText('August 2026', { exact: true })).toBeVisible();

    await page.locator('rect.hit[data-period="2026-07"]').click();
    await expect(table.getByRole('row', { name: /^Jul/ })).toHaveClass(/marked/);
    await expect(table.getByRole('row', { name: /^Aug/ })).not.toHaveClass(/marked/);

    await page.getByRole('button', { name: 'Open month' }).click();
    await expect(page.getByRole('heading', { name: 'July 2026' })).toBeVisible();
  });

  test('year view: the year by category, expenses and incomes, without limits', async ({
    page,
  }) => {
    const section = page.getByRole('region', { name: 'By category, 2026' });
    await expect(section.getByRole('tab', { name: 'Expenses' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(section.getByText('Mortgage')).toBeVisible();
    await expect(section.getByText('2 500,00 €').first()).toBeVisible();
    await section.getByRole('tab', { name: 'Incomes' }).click();
    await expect(section.getByText('Salary')).toBeVisible();
    await expect(section.getByText('4 000,00 €').first()).toBeVisible();

    // A row opens that category's own graph for the same year.
    await section.getByRole('button', { name: /Salary/ }).click();
    await expect(page.getByRole('tab', { name: 'Category' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('button', { name: /Salary.*Income category/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: '2026', exact: true })).toBeVisible();
  });

  test('category view: pick a category, see its months and the average', async ({ page }) => {
    await page.getByRole('tab', { name: 'Category' }).click();
    const picker = page.getByRole('button', { name: /Expense category/ });
    await expect(picker).toBeVisible();
    await picker.click();
    const sheet = page.getByRole('dialog', { name: 'Choose a category' });
    await sheet.getByRole('radio', { name: 'Mortgage' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Mortgage/ })).toBeVisible();
    const table = page.getByRole('table', { name: 'Amount per month for one category' });
    await expect(table.getByRole('row')).toHaveCount(1 + 12 + 2);
    await expect(table.getByRole('row', { name: /^Total de|^Total 2026/ })).toBeVisible();
    await expect(table.getByRole('row', { name: /^Monthly average/ })).toBeVisible();
    // The chart is described for a screen reader.
    await expect(page.getByRole('img', { name: /^Mortgage per month:/ })).toBeVisible();
  });

  test('category view: switched-off categories stay hidden until asked for', async ({ page }) => {
    await menuTo(page, 'Categories');
    await page.getByRole('switch', { name: 'Mortgage on' }).uncheck();
    await menuTo(page, 'Graphs');
    await page.getByRole('tab', { name: 'Category' }).click();
    await page.getByRole('button', { name: /Expense category/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Choose a category' });
    await expect(sheet.getByRole('radio', { name: 'Mortgage' })).toHaveCount(0);
    await sheet.getByRole('button', { name: 'Show switched-off categories' }).click();
    // Its history (2 500 € in July) can still be opened.
    await sheet.getByRole('radio', { name: 'Mortgage' }).click();
    await expect(page.getByRole('button', { name: /Mortgage/ })).toBeVisible();
    await expect(
      page
        .getByRole('table', { name: /one category/ })
        .getByText('2 500,00 €')
        .first(),
    ).toBeVisible();
  });

  test('last 12 months: always twelve months up to the current one, no year switch', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Last 12 months' }).click();
    const table = page.getByRole('table');
    await expect(table.getByRole('row')).toHaveCount(1 + 12 + 1);
    await expect(table.getByRole('row').nth(12)).toContainText(/^[A-Z][a-z]{2} \d{2}/);
    await expect(page.getByRole('button', { name: 'Previous year' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: /By category/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Calendar year' }).click();
    await expect(page.getByRole('region', { name: 'By category, 2026' })).toBeVisible();
  });

  test('year view only switches between years that have movements', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Next year' })).toHaveCount(0);
    // 2025 has no movements, so the previous year is 2024.
    await page.getByRole('button', { name: 'Previous year' }).click();
    await expect(page.getByRole('heading', { name: '2024', exact: true })).toBeVisible();
    await expect(page.getByRole('table').getByRole('row', { name: /^May/ })).toContainText(
      '+2 000,00 €',
    );
    await expect(page.getByRole('button', { name: 'Previous year' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Next year' }).click();
    await expect(page.getByRole('heading', { name: '2026', exact: true })).toBeVisible();
  });

  test('years view: one row per year that has movements, oldest first', async ({ page }) => {
    await page.getByRole('tab', { name: 'Yearly' }).click();
    const rows = page.getByRole('table').getByRole('row');
    await expect(rows).toHaveCount(1 + 2 + 1); // 2024 and 2026 only; 2025 has no movements
    await expect(rows.nth(1)).toContainText('2024');
    await expect(rows.nth(1)).toContainText('+2 000,00 €');
    await expect(rows.nth(2)).toContainText('2026');
    await expect(rows.nth(2)).toContainText('+1 200,00 €');
    await expect(rows.nth(3)).toContainText('+3 200,00 €');
  });
});

test('year view with a single year of data cannot switch years', async ({ page }) => {
  await openApp(page);
  await addMovement(page, {
    type: 'income',
    category: 'Salary',
    amount: '2000',
    date: '2026-07-01',
  });
  await menuTo(page, 'Graphs');
  await expect(page.getByRole('heading', { name: '2026', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous year' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Next year' })).toHaveCount(0);
});
