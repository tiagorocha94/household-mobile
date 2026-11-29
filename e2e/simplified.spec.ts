import { expect, test, type Page } from '@playwright/test';
import { addMovement, menuTo, openApp } from './helpers.ts';
import { MockServer } from './mock-server.ts';

const CODE = 'K7QD2-M9XWP';

let server: MockServer;

async function connect(page: Page): Promise<void> {
  await menuTo(page, 'Settings');
  await page.getByLabel('Enrolment code').fill(CODE);
  await page.getByRole('button', { name: 'Connect' }).click();
  await expect(page.getByText('Signed in as alice.')).toBeVisible();
}

async function simplify(page: Page): Promise<void> {
  await menuTo(page, 'Settings');
  await page.getByRole('switch', { name: 'Simplified view' }).check();
}

test.beforeEach(async ({ page }) => {
  server = new MockServer();
  server.goals = [
    {
      id: 1,
      name: 'Household',
      freeCents: 65000,
      goals: [
        {
          id: 10,
          name: 'Holidays',
          targetCents: 400000,
          allocatedCents: 220000,
          balanceCents: 220000,
        },
      ],
    },
  ];
  server.budgets.set('2026-06', {
    month: '2026-06',
    incomeCents: 385000,
    expenseCents: 100000,
    netCents: 285000,
    months: ['2026-06'],
    byGroup: [
      {
        name: 'Essential',
        percent: 100,
        budgetCents: 385000,
        spentCents: 100000,
        leftCents: 285000,
        categories: [
          { name: 'Groceries', totalCents: 100000, categoryId: 1, direction: 'expense' },
        ],
      },
    ],
  });
  await server.install(page);
  await openApp(page);
});

test.describe('simplified view', () => {
  test('is off until it is switched on in Settings', async ({ page }) => {
    await menuTo(page, 'Settings');
    await expect(page.getByRole('switch', { name: 'Simplified view' })).not.toBeChecked();
  });

  test('overview lists only categories with amounts, and can show all', async ({ page }) => {
    await addMovement(page, { category: 'Groceries', amount: '20', date: '2026-06-10' });
    await simplify(page);
    await menuTo(page, 'Overview');
    const rows = page.getByRole('region', { name: 'Expenses by category' });
    await expect(rows.getByRole('button', { name: /Groceries/ })).toBeVisible();
    await expect(rows).not.toContainText('%');
    await page.getByRole('button', { name: 'Show all categories' }).click();
    await expect(page.getByRole('button', { name: 'Show fewer categories' })).toBeVisible();
  });

  test('movements hide the filter and sort tools', async ({ page }) => {
    await simplify(page);
    await menuTo(page, 'Movements');
    await expect(page.getByRole('button', { name: 'Filter', exact: true })).toHaveCount(0);
  });

  test('goals leave out where the money is', async ({ page }) => {
    await connect(page);
    await simplify(page);
    await menuTo(page, 'Goals');
    await expect(page.locator('.goals').getByText('Holidays')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Where the money is' })).toHaveCount(0);
  });

  test('budget has no plan tab', async ({ page }) => {
    await connect(page);
    await simplify(page);
    await menuTo(page, 'Budget');
    await expect(page.getByRole('heading', { name: 'Budget by group' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Plan vs actual' })).toHaveCount(0);
  });
});
