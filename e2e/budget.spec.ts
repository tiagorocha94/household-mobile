import { expect, test, type Page } from '@playwright/test';
import { menuTo, openApp } from './helpers.ts';
import { MockServer } from './mock-server.ts';

const CODE = 'K7QD2-M9XWP';

let server: MockServer;

const group = (
  name: string,
  percent: number,
  budgetCents: number,
  spentCents: number,
  categories: { name: string; totalCents: number }[],
) => ({
  name,
  percent,
  budgetCents,
  spentCents,
  leftCents: budgetCents - spentCents,
  categories: categories.map((c) => ({ ...c, categoryId: 1, direction: 'expense' })),
});

async function connect(page: Page): Promise<void> {
  await menuTo(page, 'Settings');
  await page.getByLabel('Enrolment code').fill(CODE);
  await page.getByRole('button', { name: 'Connect' }).click();
  await expect(page.getByText('Signed in as alice.')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  server = new MockServer();
  // June 2026 is "now" in the tests: 3 850,00 earned, 3 389,00 spent, 461,00 left over.
  server.budgets.set('2026-06', {
    month: '2026-06',
    incomeCents: 385000,
    expenseCents: 338900,
    netCents: 46100,
    months: ['2026-06'],
    byGroup: [
      group('Essential', 60, 231000, 189000, [
        { name: 'Groceries', totalCents: 120000 },
        { name: 'Electricity', totalCents: 69000 },
      ]),
      group('Investment', 20, 77000, 77000, [{ name: 'Investments', totalCents: 77000 }]),
      group('Goals & Savings', 10, 38500, 29000, [{ name: 'Savings', totalCents: 29000 }]),
      group('Fun', 10, 38500, 43900, [{ name: 'Leisure', totalCents: 43900 }]),
    ],
  });
  // May has spending but no income.
  server.budgets.set('2026-05', {
    month: '2026-05',
    incomeCents: 0,
    expenseCents: 124000,
    netCents: -124000,
    months: ['2026-06', '2026-05'],
    byGroup: [
      group('Essential', 60, 0, 64000, [{ name: 'Groceries', totalCents: 64000 }]),
      group('Investment', 20, 0, 20000, [{ name: 'Investments', totalCents: 20000 }]),
      group('Goals & Savings', 10, 0, 0, []),
      group('Fun', 10, 0, 40000, [{ name: 'Leisure', totalCents: 40000 }]),
    ],
  });
  await server.install(page);
  await openApp(page);
});

test.describe('budget', () => {
  test('is not in the menu until the phone is connected to the server', async ({ page }) => {
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('button', { name: 'Budget' })).toHaveCount(0);
    await expect(page.getByText('Plans', { exact: true })).toHaveCount(0);
  });

  test('sits under Plans in the menu, with Goals, once connected', async ({ page }) => {
    await connect(page);
    await page.getByRole('button', { name: 'Menu' }).click();
    const nav = page.getByRole('navigation', { name: 'Pages' });
    await expect(nav.getByText('Plans', { exact: true })).toBeVisible();
    await expect(nav.getByText('Cashflow', { exact: true })).toBeVisible();
    await expect(nav.getByRole('button', { name: 'Goals' })).toBeVisible();
    await expect(nav.getByRole('button', { name: 'Budget' })).toBeVisible();
  });

  test('shows the spending by group, the leftover and the categories of a group', async ({
    page,
  }) => {
    await connect(page);
    await menuTo(page, 'Budget');

    await expect(page.getByRole('heading', { name: 'Budget by group' })).toBeVisible();
    const rows = page.locator('.rows');
    await expect(rows.getByText('Essential')).toBeVisible();
    await expect(rows.getByText('Fun')).toBeVisible();
    await expect(rows.getByText('Leftover')).toBeVisible();
    await expect(rows.getByText(/461,00/)).toBeVisible();
    await expect(page.getByText(/^Updated today/)).toBeVisible();

    await rows.getByRole('button', { name: /Essential/ }).click();
    await expect(rows.getByText('Groceries')).toBeVisible();
    await expect(rows.getByText('Electricity')).toBeVisible();
  });

  test('shows each group against its plan, red when over', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Budget');
    await page.getByRole('tab', { name: 'Plan vs actual' }).click();

    const plan = page.locator('.plan');
    await expect(plan.getByText('114 %')).toBeVisible();
    await expect(plan.getByText(/54,00.* over/)).toBeVisible();
    await expect(plan.getByText(/420,00.* left/)).toBeVisible();
    await expect(plan.getByText('on plan')).toBeVisible();
  });

  test('a month without income has spending and shares but no plan', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Budget');
    await page.getByRole('button', { name: 'Previous month' }).click();

    await expect(page.getByText(/No income recorded for May 2026/)).toBeVisible();
    await expect(page.locator('.rows').getByText('52 %')).toBeVisible();
    await expect(page.locator('.rows').getByText('Leftover')).toHaveCount(0);

    await page.getByRole('tab', { name: 'Plan vs actual' }).click();
    await expect(page.getByRole('heading', { name: 'No plan yet' })).toBeVisible();
    await page.getByRole('button', { name: 'See what was spent' }).click();
    await expect(page.locator('.rows').getByText('Essential')).toBeVisible();
  });

  test('says when nothing is recorded for a month', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Budget');
    await page.getByRole('button', { name: 'Previous month' }).click();
    await page.getByRole('button', { name: 'Previous month' }).click();
    await expect(page.getByText('Budget groups are not set up on the server.')).toBeVisible();
  });

  test('keeps the last answer when the server cannot be reached', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Budget');
    await expect(page.locator('.rows').getByText('Essential')).toBeVisible();

    server.mode = 'down';
    await page.getByRole('button', { name: 'Refresh' }).click();
    await expect(page.getByText('The server cannot be reached.')).toBeVisible();
    await expect(page.locator('.rows').getByText('Essential')).toBeVisible();
  });

  test('is gone, with its kept data, after the phone disconnects', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Budget');
    await expect(page.locator('.rows').getByText('Essential')).toBeVisible();

    await menuTo(page, 'Settings');
    await page.getByRole('button', { name: 'Disconnect' }).click();
    await page.getByRole('button', { name: 'Yes, disconnect' }).click();
    await expect(page.getByLabel('Enrolment code')).toBeVisible();
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('button', { name: 'Budget' })).toHaveCount(0);
  });
});
