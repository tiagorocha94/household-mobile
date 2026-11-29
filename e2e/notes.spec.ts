import { expect, test } from '@playwright/test';
import { addMovement, openApp } from './helpers.ts';

test.describe('note suggestions', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page);
    await addMovement(page, {
      category: 'Groceries',
      amount: '10',
      date: '2026-03-01',
      note: 'Weekly shop at Lidl',
    });
    await addMovement(page, {
      category: 'Groceries',
      amount: '5',
      date: '2026-03-08',
      note: 'Weekend market',
    });
    await addMovement(page, {
      category: 'Water',
      amount: '20',
      date: '2026-03-09',
      note: 'Weekly bill',
    });
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByRole('radio', { name: 'Groceries', exact: true }).click();
  });

  test('suggests earlier notes of the category from the second character, newest first', async ({
    page,
  }) => {
    const note = page.getByLabel('Note (optional)');
    const list = page.getByRole('listbox', { name: 'Earlier notes in this category' });

    await note.fill('w');
    await expect(list).toHaveCount(0);

    await note.fill('we');
    await expect(list.getByRole('option')).toHaveText(['Weekend market', 'Weekly shop at Lidl']);
    // Another category's note is not suggested.
    await expect(list).not.toContainText('Weekly bill');

    await note.fill('lid');
    await expect(list.getByRole('option')).toHaveText(['Weekly shop at Lidl']);
  });

  test('a tapped suggestion fills the note and closes the list', async ({ page }) => {
    const note = page.getByLabel('Note (optional)');
    await note.fill('mark');
    await page.getByRole('option', { name: 'Weekend market' }).click();
    await expect(note).toHaveValue('Weekend market');
    await expect(page.getByRole('listbox')).toHaveCount(0);

    // Typing again opens it again; Escape closes it without leaving the form.
    await note.fill('week');
    await expect(page.getByRole('listbox')).toBeVisible();
    await note.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Add movement' })).toBeVisible();
  });

  test('suggests nothing for a category without notes', async ({ page }) => {
    await page.getByRole('radio', { name: 'Health', exact: true }).click();
    await page.getByLabel('Note (optional)').fill('week');
    await expect(page.getByRole('listbox')).toHaveCount(0);
  });
});
