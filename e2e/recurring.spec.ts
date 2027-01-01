import { expect, test } from '@playwright/test';
import { addMovement, firstOfMonth, menuTo, openApp } from './helpers.ts';

test.describe('recurring movements', () => {
  test.beforeEach(async ({ page }) => openApp(page));

  test('starts empty and offers to add one', async ({ page }) => {
    await menuTo(page, 'Recurring');
    await expect(page.getByRole('heading', { name: 'Recurring', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Nothing repeats yet' })).toBeVisible();
    // The empty list has its own button, and only that one.
    await expect(page.getByRole('button', { name: 'Add recurring movement' })).toHaveCount(1);
    await expect(page.getByTestId('empty-state')).toContainText('created for you');
  });

  test('refuses an empty form and says why', async ({ page }) => {
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Pick a category.')).toBeVisible();
    await expect(page.getByText('Enter an amount.')).toBeVisible();
  });

  test('a first date in the future creates nothing yet and lists it with its next date', async ({
    page,
  }) => {
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    await page.getByRole('radio', { name: 'Mortgage', exact: true }).click();
    await page.getByLabel('Amount (€)').fill('750');
    await page.getByLabel('First date').fill('2999-01-15');
    await expect(page.getByTestId('created-now')).toContainText('Nothing is created now');
    await page.getByRole('button', { name: 'Save' }).click();

    const row = page.getByRole('button', { name: /Mortgage/ });
    await expect(row).toContainText('Every month, day 15');
    await expect(row).toContainText('Next: 15 Jan');
    await expect(row).toContainText('−750,00 €');
    await expect(page.getByTestId('recurring-totals')).toContainText('−750,00 €');

    await menuTo(page, 'Movements');
    await expect(page.getByText('No movements in this month yet.')).toBeVisible();
  });

  test('a first date in the past creates the missed movements, marked as recurring', async ({
    page,
  }) => {
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    await page.getByRole('radio', { name: 'Mortgage', exact: true }).click();
    await page.getByLabel('Amount (€)').fill('750');
    await page.getByLabel('First date').fill(firstOfMonth(2));
    await page.getByLabel('Note (optional)').fill('Casa');
    await expect(page.getByTestId('created-now')).toContainText('Saving adds 3 movements now');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: /Mortgage/ })).toBeVisible();

    // This month's one is on the movements page, with the marker and the note.
    await menuTo(page, 'Movements');
    const row = page.getByRole('button', { name: /Mortgage/ });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Recurring');
    await expect(row).toContainText('Casa');
    await expect(row).toContainText('−750,00 €');

    // Its edit screen says where it came from and links to the recurring movement.
    await row.click();
    await expect(page.getByText('Created from a recurring movement')).toBeVisible();
    await expect(page.getByText('Mortgage · Every month, day 1.')).toBeVisible();
    await page.getByRole('button', { name: 'View recurring movement' }).click();
    await expect(
      page.getByRole('heading', { name: 'Edit recurring movement', level: 1 }),
    ).toBeVisible();
    await expect(page.getByLabel('Amount (€)')).toHaveValue('750,00');
  });

  test('the tags of a recurring movement go to what it creates, and can be changed there', async ({
    page,
  }) => {
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    await page.getByRole('radio', { name: 'Mortgage', exact: true }).click();
    await page.getByLabel('Amount (€)').fill('750');
    await page.getByLabel('First date').fill(firstOfMonth(0));
    await page.getByLabel('Tags (optional)').fill('House');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: /Mortgage/ })).toBeVisible();

    await menuTo(page, 'Movements');
    await expect(page.getByTestId('row-tags')).toHaveText('house');

    // Changing the tags of this movement leaves the recurring movement alone.
    await page.getByRole('button', { name: /Mortgage/ }).click();
    await page.getByRole('button', { name: 'Remove house' }).click();
    await page.getByLabel('Tags (optional)').fill('flat');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByTestId('row-tags')).toHaveText('flat');

    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: /Mortgage/ }).click();
    await expect(page.getByRole('button', { name: 'Remove house' })).toBeVisible();
  });

  test('the movements list can show only the recurring ones, also from the added notice', async ({
    page,
  }) => {
    // A manual movement and a recurring one that is not due yet (in the year 2999).
    await addMovement(page, { category: 'Groceries', amount: '12', date: '2999-01-10' });
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    await page.getByRole('radio', { name: 'Mortgage', exact: true }).click();
    await page.getByLabel('Amount (€)').fill('750');
    await page.getByLabel('First date').fill('2999-01-15');
    await page.getByRole('button', { name: 'Save' }).click();

    // Time passes and the app comes back to the foreground: it creates the movement and
    // says so on the overview, whose link opens the list already on the recurring ones.
    await page.clock.setSystemTime(new Date('2999-01-16T10:00:00'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await menuTo(page, 'Overview');
    await page.getByRole('button', { name: 'View movement' }).click();

    const toggle = page.getByRole('button', { name: 'Recurring', exact: true });
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: /Mortgage/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Groceries/ })).toBeHidden();
    await expect(page.getByTestId('movement-totals')).toContainText('1 movement');

    // Switching it off lists everything; on again, only the recurring ones.
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('button', { name: /Groceries/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Mortgage/ })).toBeVisible();
    await toggle.click();
    await expect(page.getByRole('button', { name: /Groceries/ })).toBeHidden();
  });

  test('can be paused and given an end date, shown in the list', async ({ page }) => {
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    await page.getByRole('radio', { name: 'Mortgage', exact: true }).click();
    await page.getByLabel('Amount (€)').fill('750');
    await page.getByLabel('First date').fill('2999-01-15');

    // The pause and the end date are folded away, and the summary says what they hold.
    const more = page.getByRole('button', { name: /More options/ });
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(more).toContainText('Active · No end date');
    await expect(page.getByLabel('Ends on (optional)')).toBeHidden();
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');

    // An end date before the first date is refused, on its own field.
    await page.getByLabel('Ends on (optional)').fill('2999-01-14');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('The end date cannot be before the first date.')).toBeVisible();
    await page.getByLabel('Ends on (optional)').fill('2999-06-15');
    await expect(more).toContainText('Active · Ends 15 Jun 2999');

    await page.getByRole('switch', { name: 'Active' }).click();
    await expect(page.getByRole('switch', { name: 'Active' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await expect(page.getByTestId('created-now')).toContainText('Paused');
    await page.getByRole('button', { name: 'Save' }).click();

    const row = page.getByRole('button', { name: /Mortgage/ });
    await expect(row).toContainText('Paused');
    await expect(row).toContainText('Ends 15 Jun 2999');
    // The labels are in the column of the amount, and the description stays on the left.
    await expect(row.locator('.side')).toContainText('Paused');
    await expect(row.locator('.text')).not.toContainText('Paused');
    await expect(row).not.toContainText('Next:');
    // A paused one is left out of the monthly total.
    await expect(page.getByTestId('recurring-totals')).toBeHidden();

    // Turned on again, it has its next date and counts.
    await row.click();
    await expect(page.getByRole('button', { name: /More options/ })).toContainText(
      'Paused · Ends 15 Jun 2999',
    );
    await page.getByRole('button', { name: /More options/ }).click();
    await page.getByRole('switch', { name: 'Active' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(row).not.toContainText('Paused');
    await expect(row).toContainText('Next: 15 Jan');
    await expect(page.getByTestId('recurring-totals')).toContainText('−750,00 €');
  });

  test('the automatic switch comes before the amount it changes', async ({ page }) => {
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    const auto = page.getByRole('switch', { name: 'Create automatically' });
    const amount = page.getByLabel('Amount (€)');
    const autoBox = await auto.boundingBox();
    const amountBox = await amount.boundingBox();
    expect(autoBox!.y).toBeLessThan(amountBox!.y);

    // All categories are on the screen, with no extra tap.
    await expect(page.getByRole('radio', { name: 'Miscellaneous', exact: true })).toBeVisible();
    await auto.click();
    await expect(page.getByLabel('Amount (€, optional)')).toBeVisible();
  });

  test('one that asks first needs no amount and creates no movement by itself', async ({
    page,
  }) => {
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    await page.getByRole('radio', { name: 'Electricity', exact: true }).click();
    await page.getByLabel('First date').fill(firstOfMonth(2));

    // Automatic needs an amount.
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Enter an amount.')).toBeVisible();

    await page.getByRole('switch', { name: 'Create automatically' }).click();
    await expect(page.getByLabel('Amount (€, optional)')).toBeVisible();
    await expect(page.getByTestId('created-now')).toContainText(
      'Saving makes 3 movements to confirm now',
    );
    await page.getByRole('button', { name: 'Save' }).click();

    const row = page.getByRole('button', { name: /Electricity/ });
    await expect(row).toContainText('Asks first');
    await expect(row).toContainText('—');
    await expect(page.getByTestId('recurring-totals')).toBeHidden();

    // Nothing was added to the movements.
    await menuTo(page, 'Movements');
    await expect(page.getByText('No movements in this month yet.')).toBeVisible();
  });

  test('movements to confirm: noticed, confirmed with an amount, or skipped', async ({ page }) => {
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    await page.getByRole('radio', { name: 'Electricity', exact: true }).click();
    await page.getByLabel('First date').fill(firstOfMonth(2));
    await page.getByRole('switch', { name: 'Create automatically' }).click();
    await page.getByRole('button', { name: 'Save' }).click();

    // The overview tells, and its balance does not count them.
    await menuTo(page, 'Overview');
    const notice = page.getByTestId('pending-notice');
    await expect(notice).toContainText('3 movements to confirm');
    await expect(notice).toContainText('Electricity');
    await expect(page.getByText('No movements in this month yet.')).toBeHidden();
    await notice.getByRole('button', { name: 'Review' }).click();

    // The movements page lists them above, not counted.
    const section = page.getByRole('region', { name: 'To confirm · 3' });
    await expect(section).toBeVisible();
    await expect(page.getByText('No movements in this month yet.')).toBeVisible();

    // Confirm the first one with an amount.
    await section
      .getByRole('button', { name: /Electricity/ })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: 'Confirm movement', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Add movement' }).click();
    await expect(page.getByText('Enter an amount.')).toBeVisible();
    await page.getByLabel('Amount (€)').fill('41,30');
    await page.getByRole('button', { name: 'Add movement' }).click();

    // It is a real, recurring-marked movement now, and two are left.
    await expect(page.getByRole('region', { name: 'To confirm · 2' })).toBeVisible();
    await expect(page.getByTestId('movement-totals')).toContainText('1 movement');
    await expect(page.getByRole('button', { name: /Electricity.*41,30/ }).last()).toContainText(
      'Recurring',
    );

    // Skip another one.
    await page
      .getByRole('region', { name: 'To confirm · 2' })
      .getByRole('button', { name: /Electricity/ })
      .first()
      .click();
    await page.getByRole('button', { name: 'Skip this time' }).click();
    await expect(page.getByText('Skip this one?')).toBeVisible();
    await page.getByRole('button', { name: 'Yes, skip' }).click();
    await expect(page.getByRole('region', { name: 'To confirm · 1' })).toBeVisible();

    // The notice on the overview follows, and can be dismissed.
    await menuTo(page, 'Overview');
    await expect(page.getByTestId('pending-notice')).toContainText('1 movement to confirm');
    await page.getByTestId('pending-notice').getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.getByTestId('pending-notice')).toBeHidden();
  });

  test('edits a recurring movement and deletes it, keeping what it created', async ({ page }) => {
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    await page.getByRole('radio', { name: 'Mortgage', exact: true }).click();
    await page.getByLabel('Amount (€)').fill('750');
    await page.getByLabel('First date').fill(firstOfMonth(0));
    await page.getByRole('button', { name: 'Save' }).click();

    await page.getByRole('button', { name: /Mortgage/ }).click();
    await page.getByLabel('Amount (€)').fill('800');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: /Mortgage/ })).toContainText('−800,00 €');

    // The movement already created keeps its amount.
    await menuTo(page, 'Movements');
    await expect(page.getByRole('button', { name: /Mortgage/ })).toContainText('−750,00 €');

    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: /Mortgage/ }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('Delete this recurring movement?')).toBeVisible();
    await page.getByRole('button', { name: 'Yes, delete' }).click();
    await expect(page.getByRole('heading', { name: 'Nothing repeats yet' })).toBeVisible();

    await menuTo(page, 'Movements');
    const kept = page.getByRole('button', { name: /Mortgage/ });
    await expect(kept).toContainText('−750,00 €');
    await expect(kept).not.toContainText('Recurring');
  });

  test('keeps a yearly one apart from the monthly total', async ({ page }) => {
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    await page.getByRole('radio', { name: 'Insurance', exact: true }).click();
    await page.getByLabel('Amount (€)').fill('312,40');
    await page.getByRole('tab', { name: 'Every year' }).click();
    await page.getByLabel('First date').fill('2999-03-12');
    await page.getByRole('button', { name: 'Save' }).click();
    const row = page.getByRole('button', { name: /Insurance/ });
    await expect(row).toContainText('Every year, 12 Mar');
    await expect(page.getByTestId('recurring-totals')).toHaveCount(0);
  });
});
