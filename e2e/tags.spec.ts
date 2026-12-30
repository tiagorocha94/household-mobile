import { expect, test, type Page } from '@playwright/test';
import { addMovement, openApp } from './helpers.ts';

/** Opens the add form on Groceries with a valid amount and date. */
async function openForm(page: Page) {
  await page.getByRole('button', { name: 'Add expense' }).click();
  await page.getByRole('radio', { name: 'Groceries', exact: true }).click();
  await page.getByLabel('Amount (€)').fill('10');
  await page.getByLabel('Date').fill('2026-03-01');
}

/** Saving shows the home screen; the list of movements is one tap away. */
async function showList(page: Page) {
  await page.getByRole('button', { name: 'Movements list' }).click();
  await expect(page.getByRole('heading', { name: 'Movements', exact: true })).toBeVisible();
}

test.describe('tags', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page);
  });

  test('a typed tag becomes a lower-case chip on Enter, and shows in the list after saving', async ({
    page,
  }) => {
    await openForm(page);
    const tags = page.getByLabel('Tags (optional)');
    await tags.fill('Holiday');
    await tags.press('Enter');
    // Enter added the tag; it did not save the form.
    await expect(page.getByRole('heading', { name: 'Add movement' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove holiday' })).toBeVisible();
    await expect(page.getByText('1 of 3')).toBeVisible();

    await page.getByRole('button', { name: 'Save' }).click();
    await page
      .getByRole('button', { name: 'Movements' })
      .first()
      .click()
      .catch(() => {});
    await expect(page.getByTestId('row-tags').first()).toHaveText('holiday');
  });

  test('text still being typed is added when saving, so it is not lost', async ({ page }) => {
    await openForm(page);
    await page.getByLabel('Tags (optional)').fill('kids');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { name: 'Add movement' })).toHaveCount(0);
    await showList(page);
    await expect(page.getByTestId('row-tags').first()).toHaveText('kids');
  });

  test('offers the tags used before, narrowed while typing, and adds one on a tap', async ({
    page,
  }) => {
    await addMovement(page, {
      category: 'Groceries',
      amount: '5',
      date: '2026-03-02',
    });
    // Tags are not typed by addMovement: add them through the form.
    await openForm(page);
    await page.getByLabel('Tags (optional)').fill('school');
    await page.getByRole('button', { name: 'Save' }).click();

    await openForm(page);
    const used = page.getByRole('group', { name: 'Tags used before' });
    await expect(used.getByRole('button', { name: 'school' })).toBeVisible();

    await page.getByLabel('Tags (optional)').fill('sch');
    await used.getByRole('button', { name: 'school' }).click();
    await expect(page.getByRole('button', { name: 'Remove school' })).toBeVisible();
    // Used tags are not offered a second time, and a new text offers "+ Add".
    await page.getByLabel('Tags (optional)').fill('gift');
    await expect(used.getByRole('button', { name: '+ Add “gift”' })).toBeVisible();
    await expect(used.getByRole('button', { name: 'school' })).toHaveCount(0);
  });

  test('stops at three tags and says so, and removing one makes room again', async ({ page }) => {
    await openForm(page);
    const tags = page.getByLabel('Tags (optional)');
    for (const tag of ['a', 'b', 'c']) {
      await tags.fill(tag);
      await tags.press('Enter');
    }
    await expect(page.getByText('3 of 3')).toBeVisible();
    await expect(page.getByLabel('Tags (optional)')).toHaveCount(0);
    await expect(page.getByText('Up to 3 tags. Remove one to add another.')).toBeVisible();

    await page.getByRole('button', { name: 'Remove b' }).click();
    await expect(page.getByLabel('Tags (optional)')).toBeVisible();
    await expect(page.getByText('2 of 3')).toBeVisible();
  });

  test('refuses a tag with a comma and keeps the form open', async ({ page }) => {
    await openForm(page);
    await page.getByLabel('Tags (optional)').fill('a,b');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('alert')).toContainText('cannot contain a comma');
    await expect(page.getByRole('heading', { name: 'Add movement' })).toBeVisible();
  });

  test('an edit changes and removes tags', async ({ page }) => {
    await openForm(page);
    await page.getByLabel('Tags (optional)').fill('kids');
    await page.getByRole('button', { name: 'Save' }).click();
    await showList(page);

    await page.getByTestId('row-tags').first().click();
    await expect(page.getByRole('button', { name: 'Remove kids' })).toBeVisible();
    await page.getByRole('button', { name: 'Remove kids' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    // An edit returns to the list it was opened from.
    await expect(page.getByRole('heading', { name: 'Movements', exact: true })).toBeVisible();
    await expect(page.getByTestId('row-tags')).toHaveCount(0);
  });
});
