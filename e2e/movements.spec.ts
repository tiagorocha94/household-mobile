import { expect, test, type Page } from '@playwright/test';
import { addMovement, menuTo, openApp, pageText } from './helpers.ts';

test.describe('movements', () => {
  test.beforeEach(async ({ page }) => openApp(page));

  test('adds an expense, shows it in the totals and on the movements page', async ({ page }) => {
    await addMovement(page, {
      category: 'Groceries',
      amount: '12,5',
      date: '2026-03-10',
      note: 'Weekly shop',
    });

    // Saving shows the month of the movement on the home screen.
    await expect(page.getByRole('heading', { name: 'March 2026' })).toBeVisible();
    const totals = page.getByRole('region', { name: 'Expenses by category' });
    await expect(totals).toContainText('Groceries');
    await expect(totals).toContainText('100 %');
    await expect(totals).toContainText('12,50 €');
    await expect(
      page.getByRole('img', { name: /Expenses by category, total 12,50 €/ }),
    ).toBeVisible();
    // The list of movements is not on the home screen.
    await expect(page.getByText('Weekly shop')).toHaveCount(0);
    await expect(page.getByTestId('month-balance')).toContainText('−12,50 €');

    await page.getByRole('button', { name: 'Movements list' }).click();
    await expect(page.getByRole('heading', { name: 'Movements', exact: true })).toBeVisible();
    await expect(page.getByText('Weekly shop')).toBeVisible();
    await expect(page.getByRole('button', { name: /12,50 €/ })).toBeVisible();
  });

  test('refuses an empty category and a bad amount, and says why', async ({ page }) => {
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Pick a category.')).toBeVisible();
    await expect(page.getByText('Enter an amount.')).toBeVisible();

    await page.getByRole('radio', { name: 'Water', exact: true }).click();
    await page.getByLabel('Amount (€)').fill('1e3');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Use digits only, for example 12,50.')).toBeVisible();

    await page.getByLabel('Amount (€)').fill('0');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('The amount must be greater than zero.')).toBeVisible();
  });

  test('moves focus on after a category and after a date, for fast entry', async ({ page }) => {
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByRole('radio', { name: 'Electricity', exact: true }).click();
    await expect(page.getByLabel('Amount (€)')).toBeFocused();
    await page.getByLabel('Date').fill('2026-03-11');
    await expect(page.getByLabel('Note (optional)')).toBeFocused();
  });

  test('edits and deletes from the movements page, returning to it each time', async ({ page }) => {
    await addMovement(page, {
      category: 'Restaurant',
      amount: '30',
      date: '2026-03-12',
      note: 'Lunch',
    });
    await page.getByRole('button', { name: 'Movements list' }).click();

    await page.getByRole('button', { name: /Lunch/ }).click();
    await expect(page.getByRole('heading', { name: 'Edit movement' })).toBeVisible();
    await page.getByLabel('Amount (€)').fill('31,5');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { name: 'Movements', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /31,50 €/ })).toBeVisible();

    await page.getByRole('button', { name: /Lunch/ }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('Delete this movement? This cannot be undone.')).toBeVisible();
    await page.getByRole('button', { name: 'Keep' }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Yes, delete' }).click();
    await expect(page.getByRole('heading', { name: 'Movements', exact: true })).toBeVisible();
    await expect(page.getByText('No movements in this month yet.')).toBeVisible();
  });

  test('the back button of the form returns to the page it was opened from', async ({ page }) => {
    await page.getByRole('button', { name: 'Movements list' }).click();
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('heading', { name: 'Movements', exact: true })).toBeVisible();

    await menuTo(page, 'Overview');
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('heading', { name: 'Cashflow' })).toBeVisible();
  });

  test('keeps expenses and incomes apart', async ({ page }) => {
    await addMovement(page, { category: 'Groceries', amount: '40', date: '2026-03-05' });
    await addMovement(page, {
      type: 'income',
      category: 'Salary',
      amount: '2000',
      date: '2026-03-01',
    });

    await expect(page.getByRole('tab', { name: 'Incomes' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const text = await pageText(page);
    expect(text).toContain('Salary');
    expect(text).toContain('2 000,00 €');
    expect(text).not.toContain('Groceries');
    // The month balance stays on screen whichever tab is open.
    await expect(page.getByTestId('month-balance')).toContainText('Balance');
    await expect(page.getByTestId('month-balance')).toContainText('+1 960,00 €');

    // The movements page has no type tabs: both are listed, in and out marked by sign.
    await menuTo(page, 'Movements');
    await expect(page.getByRole('tab')).toHaveCount(0);
    const list = await pageText(page);
    expect(list).toContain('Groceries');
    expect(list).toContain('−40,00 €');
    expect(list).toContain('Salary');
    expect(list).toContain('+2 000,00 €');
    // Newest first: the 5th before the 1st.
    expect(list.indexOf('Groceries')).toBeLessThan(list.indexOf('Salary'));
  });

  test('hides amounts on the overview but always shows them on the movements page', async ({
    page,
  }) => {
    await addMovement(page, { category: 'Groceries', amount: '40', date: '2026-03-05' });
    await menuTo(page, 'Settings');
    const hideAmounts = page.getByRole('switch', { name: 'Hide amounts' });
    await expect(hideAmounts).not.toBeChecked();
    await hideAmounts.check();

    await menuTo(page, 'Overview');
    await expect(page.getByTestId('month-balance')).toContainText('Hidden');
    await expect(page.getByRole('region', { name: 'Expenses by category' })).toContainText(
      'Hidden',
    );
    await expect(
      page.getByRole('img', { name: 'Expenses by category, amounts hidden.' }),
    ).toBeVisible();
    const overview = await pageText(page);
    expect(overview).not.toContain('40,00 €');
    // A blurred made-up figure stands in for each amount; the real one is not in the page at all.
    await expect(page.getByTestId('month-balance').getByTestId('blurred-amount')).toBeVisible();
    expect(await page.content()).not.toContain('40,00');

    await menuTo(page, 'Movements');
    await expect(page.getByRole('button', { name: /40,00 €/ })).toBeVisible();

    await menuTo(page, 'Settings');
    await expect(page.getByRole('switch', { name: 'Hide amounts' })).toBeChecked();
    await page.getByRole('switch', { name: 'Hide amounts' }).uncheck();
    await menuTo(page, 'Overview');
    await expect(page.getByTestId('month-balance')).toContainText('−40,00 €');
  });

  test('an eye on the overview shows hidden amounts until the app is left', async ({ page }) => {
    await addMovement(page, { category: 'Groceries', amount: '40', date: '2026-03-05' });
    await menuTo(page, 'Overview');
    // Hide amounts is off: no eye.
    await expect(page.getByTestId('reveal-amounts')).toHaveCount(0);

    await menuTo(page, 'Settings');
    await page.getByRole('switch', { name: 'Hide amounts' }).check();
    await menuTo(page, 'Overview');
    const eye = page.getByRole('button', { name: 'Show amounts' });
    await expect(page.getByTestId('month-balance')).toContainText('Hidden');

    await eye.click();
    await expect(page.getByRole('status').filter({ hasText: 'Amounts shown' })).toBeAttached();
    await expect(page.getByTestId('month-balance')).toContainText('−40,00 €');
    // The same button now hides them again.
    await page.getByRole('button', { name: 'Hide amounts again' }).click();
    await expect(page.getByTestId('month-balance')).toContainText('Hidden');

    // Shown again, then the app is left (the page is hidden): hidden once more.
    await page.getByRole('button', { name: 'Show amounts' }).click();
    await expect(page.getByTestId('month-balance')).toContainText('−40,00 €');
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByTestId('month-balance')).toContainText('Hidden');
  });

  test('filters by categories of both types from the filter sheet, keeping choices between tabs', async ({
    page,
  }) => {
    await addMovement(page, { category: 'Groceries', amount: '40', date: '2026-03-05' });
    await addMovement(page, { category: 'Restaurant', amount: '30', date: '2026-03-12' });
    await addMovement(page, {
      type: 'income',
      category: 'Salary',
      amount: '2000',
      date: '2026-03-01',
    });
    await menuTo(page, 'Movements');
    const totals = page.getByTestId('movement-totals');
    await expect(totals).toContainText('3 movements');

    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Filter by category' });
    await sheet.getByRole('checkbox', { name: 'Groceries' }).check();
    await expect(sheet.getByRole('tab', { name: 'Expenses · 1' })).toBeVisible();
    // The other tab keeps its own choices, and Select all / Clear only act on the open tab.
    await sheet.getByRole('tab', { name: 'Incomes' }).click();
    await sheet.getByRole('checkbox', { name: 'Salary' }).check();
    await expect(sheet.getByText('2 selected in total')).toBeVisible();
    await sheet.getByRole('tab', { name: /Expenses/ }).click();
    await expect(sheet.getByRole('checkbox', { name: 'Groceries' })).toBeChecked();
    await expect(sheet.getByRole('button', { name: 'Show 2 movements' })).toBeVisible();
    await sheet.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(sheet.getByRole('tab', { name: 'Incomes · 1' })).toBeVisible();
    await sheet.getByRole('checkbox', { name: 'Groceries' }).check();
    await sheet.getByRole('button', { name: 'Show 2 movements' }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(totals).toContainText('2 movements');
    await expect(totals).toContainText('+2 000,00 €');
    await expect(totals).toContainText('−40,00 €');
    await expect(page.getByRole('button', { name: 'Filter · 2' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove Groceries' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove Salary' })).toBeVisible();

    await page.getByRole('button', { name: 'Clear all' }).click();
    await expect(totals).toContainText('3 movements');
    await expect(page.getByRole('button', { name: 'Remove Groceries' })).toHaveCount(0);

    // Reset in the sheet, and Escape closes it.
    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    await page.getByRole('dialog').getByRole('checkbox', { name: 'Restaurant' }).check();
    await page.getByRole('button', { name: 'Reset' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(totals).toContainText('3 movements');
  });

  test('a switched-off category can still be unselected, and is not offered otherwise', async ({
    page,
  }) => {
    await menuTo(page, 'Categories');
    await page.getByRole('switch', { name: 'Water on' }).uncheck();
    await menuTo(page, 'Movements');
    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('checkbox', { name: 'Water' })).toHaveCount(0);
    await expect(sheet.getByRole('checkbox', { name: 'Groceries' })).toBeVisible();
  });

  test('tapping a category total lists only that category, and the filter can be cleared', async ({
    page,
  }) => {
    await addMovement(page, {
      category: 'Groceries',
      amount: '40',
      date: '2026-03-05',
      note: 'Weekly shop',
    });
    await addMovement(page, {
      category: 'Restaurant',
      amount: '30',
      date: '2026-03-12',
      note: 'Lunch',
    });

    await page
      .getByRole('region', { name: 'Expenses by category' })
      .getByRole('button', { name: /Groceries/ })
      .click();
    await expect(page.getByRole('heading', { name: 'Movements', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'March 2026' })).toBeVisible();
    await expect(page.getByText('Weekly shop')).toBeVisible();
    await expect(page.getByText('Lunch')).toHaveCount(0);
    // The totals line follows the list.
    await expect(page.getByTestId('movement-totals')).toContainText('1 movement');
    await expect(page.getByTestId('movement-totals')).toContainText('−40,00 €');

    // Adding from the filtered list starts with that category picked.
    await page.getByRole('button', { name: 'Add expense' }).click();
    await expect(page.getByRole('radio', { name: 'Groceries', exact: true })).toBeChecked();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByText('Lunch')).toHaveCount(0);

    await page.getByRole('button', { name: 'Remove Groceries' }).click();
    await expect(page.getByText('Weekly shop')).toBeVisible();
    await expect(page.getByText('Lunch')).toBeVisible();
    // Without a filter the line is still there, for the whole month.
    await expect(page.getByTestId('movement-totals')).toContainText('2 movements');
    await expect(page.getByTestId('movement-totals')).toContainText('+0,00 €');
    await expect(page.getByTestId('movement-totals')).toContainText('−70,00 €');

    // Opening Movements from the menu never starts filtered.
    await menuTo(page, 'Overview');
    await page
      .getByRole('region', { name: 'Expenses by category' })
      .getByRole('button', { name: /Restaurant/ })
      .click();
    await expect(page.getByText('Weekly shop')).toHaveCount(0);
    await menuTo(page, 'Movements');
    await expect(page.getByText('Weekly shop')).toBeVisible();
  });
  test('sorts by date or amount, composes with the filter, and resets on leaving', async ({
    page,
  }) => {
    await addMovement(page, { category: 'Groceries', amount: '10', date: '2026-03-02' });
    await addMovement(page, { category: 'Water', amount: '90', date: '2026-03-05' });
    await addMovement(page, { category: 'Groceries', amount: '40', date: '2026-03-09' });
    await menuTo(page, 'Movements');
    const order = async () =>
      (await page.getByRole('list').last().getByRole('button').allInnerTexts()).map(
        (t) => /(\d+),00/.exec(t)![1],
      );
    expect(await order()).toEqual(['40', '90', '10']);

    const sortButton = page.getByRole('button', { name: 'Sort', exact: true });
    await sortButton.click();
    await page.getByRole('radio', { name: 'Amount, highest first' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(sortButton).toContainText('Highest');
    expect(await order()).toEqual(['90', '40', '10']);

    await sortButton.click();
    await page.getByRole('radio', { name: 'Date, oldest first' }).click();
    expect(await order()).toEqual(['10', '90', '40']);

    // Sorting and filtering work together.
    await sortButton.click();
    await page.getByRole('radio', { name: 'Amount, lowest first' }).click();
    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    await page.getByRole('dialog').getByRole('checkbox', { name: 'Groceries' }).check();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Show 2 movements/ })
      .click();
    expect(await order()).toEqual(['10', '40']);

    // Leaving the page resets it.
    await menuTo(page, 'Overview');
    await menuTo(page, 'Movements');
    await expect(sortButton).toContainText('Newest');
    expect(await order()).toEqual(['40', '90', '10']);
  });
});

test.describe('duplicate warning', () => {
  test.beforeEach(async ({ page }) => openApp(page));

  test('warns about a movement with the same category, amount and day, and still saves it', async ({
    page,
  }) => {
    await addMovement(page, { category: 'Groceries', amount: '12,50', date: '2026-03-10' });

    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByRole('radio', { name: 'Groceries', exact: true }).click();
    await page.getByLabel('Amount (€)').fill('12,50');
    await page.getByLabel('Date').fill('2026-03-10');
    const warning = page.getByTestId('duplicate-warning');
    await expect(warning).toContainText('Looks like a duplicate.');
    await expect(warning).toContainText('Groceries, 12,50 € on 10 Mar 2026');

    // A different amount is not a duplicate.
    await page.getByLabel('Amount (€)').fill('12,60');
    await expect(warning).toHaveCount(0);
    await page.getByLabel('Amount (€)').fill('12,50');
    await expect(warning).toBeVisible();

    // The warning never blocks saving.
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('button', { name: 'Movements list' }).click();
    await expect(page.getByRole('button', { name: /12,50 €/ })).toHaveCount(2);
  });

  test('can open the existing movement, and does not warn when editing', async ({ page }) => {
    await addMovement(page, { category: 'Groceries', amount: '12,50', date: '2026-03-10' });

    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByRole('radio', { name: 'Groceries', exact: true }).click();
    await page.getByLabel('Amount (€)').fill('12,50');
    await page.getByLabel('Date').fill('2026-03-10');
    await page.getByRole('button', { name: 'View the existing movement' }).click();

    await expect(page.getByRole('heading', { name: 'Edit movement' })).toBeVisible();
    await expect(page.getByLabel('Amount (€)')).toHaveValue('12,50');
    await expect(page.getByTestId('duplicate-warning')).toHaveCount(0);
  });
});

test.describe('undo a deleted movement', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page);
    await addMovement(page, { category: 'Groceries', amount: '12,50', date: '2026-03-10' });
    await addMovement(page, { category: 'Restaurant', amount: '30', date: '2026-03-11' });
    await menuTo(page, 'Movements');
  });

  async function deleteMovement(page: Page, name: RegExp): Promise<void> {
    await page.getByRole('button', { name }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Yes, delete' }).click();
  }

  test('Undo brings the movement back as it was', async ({ page }) => {
    await deleteMovement(page, /Groceries/);

    // Gone from the list and the totals, with the bar offering to undo.
    const bar = page.getByTestId('undo-bar');
    await expect(bar).toContainText('Movement deleted');
    await expect(page.getByRole('button', { name: /Groceries/ })).toHaveCount(0);
    await expect(page.getByTestId('movement-totals')).toContainText('1 movement');

    await bar.getByRole('button', { name: 'Undo' }).click();
    await expect(bar).toBeHidden();
    await expect(page.getByRole('button', { name: /Groceries.*12,50 €/ })).toBeVisible();
    await expect(page.getByTestId('movement-totals')).toContainText('2 movements');

    // It stays, also once the time would have been over.
    await page.waitForTimeout(6500);
    await expect(page.getByRole('button', { name: /Groceries/ })).toBeVisible();
  });

  test('without Undo the movement is deleted when the bar goes away', async ({ page }) => {
    await deleteMovement(page, /Groceries/);
    await expect(page.getByTestId('undo-bar')).toBeVisible();
    await expect(page.getByTestId('undo-bar')).toBeHidden({ timeout: 10_000 });

    await menuTo(page, 'Overview');
    await menuTo(page, 'Movements');
    await expect(page.getByRole('button', { name: /Groceries/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Restaurant/ })).toBeVisible();
  });

  test('deleting another movement finishes the first one; only the last can be undone', async ({
    page,
  }) => {
    await deleteMovement(page, /Groceries/);
    await deleteMovement(page, /Restaurant/);
    await expect(page.getByRole('button', { name: /Groceries|Restaurant/ })).toHaveCount(0);

    await page.getByTestId('undo-bar').getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('button', { name: /Restaurant/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Groceries/ })).toHaveCount(0);
  });

  test('the bar fits the screen at a very large font', async ({ page }) => {
    await deleteMovement(page, /Groceries/);
    await page.addStyleTag({ content: 'html { font-size: 28px; }' });
    const width = page.viewportSize()!.width;
    const box = await page.getByTestId('undo-bar').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    const undo = await page.getByRole('button', { name: 'Undo' }).boundingBox();
    expect(undo!.x + undo!.width).toBeLessThanOrEqual(width);
  });
});
