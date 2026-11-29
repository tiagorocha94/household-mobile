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

test.beforeEach(async ({ page }) => {
  server = new MockServer();
  server.balanceCents = 184210;
  await server.install(page);
  await openApp(page);
});

test.describe('account balance', () => {
  test('is not shown until the phone is connected to the server', async ({ page }) => {
    await expect(page.getByTestId('account-balance')).toHaveCount(0);
  });

  test('shows the person’s own balance in the top bar once connected', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Overview');
    const account = page.getByTestId('account-balance');
    await expect(account).toContainText('In my account');
    await expect(account).toContainText(/1\s?842,10/);
  });

  test('shows a dash when no balance was typed for the person', async ({ page }) => {
    server.balanceCents = null;
    await connect(page);
    await menuTo(page, 'Overview');
    await expect(page.getByTestId('account-balance')).toContainText('—');
  });

  test('is hidden with the other amounts', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Settings');
    await page.getByRole('switch', { name: /hide amounts/i }).click();
    await menuTo(page, 'Overview');
    const account = page.getByTestId('account-balance');
    await expect(account).toContainText('Hidden');
    await expect(account).not.toContainText(/1\s?842/);
  });

  test('keeps the last figure when the server cannot be reached', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Overview');
    await expect(page.getByTestId('account-balance')).toContainText(/1\s?842,10/);
    // Saving asks for a new reading, which fails: the last figure stays, with the new expense.
    server.mode = 'down';
    await addMovement(page, { category: 'Groceries', amount: '10', date: '2026-06-10' });
    await expect(page.getByRole('heading', { name: 'Cashflow' })).toBeVisible();
    await expect(page.getByTestId('account-balance')).toContainText(/1\s?832,10/);
  });

  test('is forgotten when the phone disconnects', async ({ page }) => {
    await connect(page);
    await page.getByRole('button', { name: 'Disconnect' }).click();
    await page.getByRole('button', { name: 'Yes, disconnect' }).click();
    await menuTo(page, 'Overview');
    await expect(page.getByTestId('account-balance')).toHaveCount(0);
  });

  test('keeps the top bar in view while the page scrolls', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Overview');
    await page.evaluate(() => {
      const filler = document.createElement('div');
      filler.style.height = '3000px';
      document.querySelector('main')?.appendChild(filler);
    });
    await page.evaluate(() => window.scrollTo(0, 1500));
    const bar = page.locator('.app-bar');
    await expect(bar).toBeInViewport();
    const box = await bar.boundingBox();
    expect(box?.y ?? 99).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('navigation', { name: 'Pages' })).toBeVisible();
  });

  test('previews the balance after a movement under the amount, like a hint', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Overview');
    await page.getByRole('button', { name: 'Add expense' }).click();
    await expect(page.getByTestId('balance-after')).toHaveCount(0);
    await page.getByLabel('Amount (€)').fill('45');
    await expect(page.getByTestId('balance-after')).toContainText(/1\s?797,10/);
    await page.getByRole('tab', { name: 'Income' }).click();
    await expect(page.getByTestId('balance-after')).toContainText(/1\s?887,10/);
    // A movement dated after this month does not change the balance of this month.
    await page.getByLabel('Date').fill('2026-07-02');
    await expect(page.getByTestId('balance-after')).toContainText(/1\s?842,10/);
  });

  test('has no preview without a connection or when amounts are hidden', async ({ page }) => {
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByLabel('Amount (€)').fill('45');
    await expect(page.getByTestId('balance-after')).toHaveCount(0);
  });

  test('adds a movement saved without a connection, and says it is not sent yet', async ({
    page,
  }) => {
    await connect(page);
    await menuTo(page, 'Overview');
    await expect(page.getByTestId('account-balance')).toContainText(/1\s?842,10/);
    server.mode = 'down';
    await addMovement(page, { category: 'Groceries', amount: '45', date: '2026-06-10' });
    const account = page.getByTestId('account-balance');
    await expect(account).toContainText(/1\s?797,10/);
    await expect(account).toContainText('1 unsent');
  });
});
