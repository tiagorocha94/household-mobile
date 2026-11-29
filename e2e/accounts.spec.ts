import { expect, test, type Page } from '@playwright/test';
import { menuTo, openApp } from './helpers.ts';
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
  server.accounts = {
    savings: [
      {
        id: 1,
        name: 'Rainy day',
        owner: 'alice',
        targetCents: 500000,
        notes: '',
        balanceCents: 320000,
        progressPct: 64,
        lastSnapshotMonth: '2026-05',
      },
      {
        id: 2,
        name: 'Holidays',
        owner: null,
        targetCents: null,
        notes: '',
        balanceCents: 80000,
        progressPct: 0,
        lastSnapshotMonth: null,
      },
    ],
    entities: [
      { id: 3, name: 'Trading212', kind: 'broker', user: 'alice', currentValueCents: 981000 },
      { id: 4, name: 'XTB', kind: 'broker', user: 'bob', currentValueCents: 760000 },
    ],
    instruments: {
      3: [
        {
          id: 7,
          name: 'VWCE',
          type: 'etf',
          allocatedCents: 400000,
          currentValueCents: 401000,
          lastSnapshotMonth: '2026-05',
        },
      ],
      4: [],
    },
    credits: [
      {
        id: 5,
        name: 'Home loan',
        status: 'active',
        expectedDay: 5,
        outstandingPrincipalCents: 12890000,
        progressPct: 34,
        lastPaymentMonth: '2026-05',
      },
      {
        id: 6,
        name: 'Car',
        status: 'paid_off',
        expectedDay: null,
        outstandingPrincipalCents: 0,
        progressPct: 100,
        lastPaymentMonth: '2026-04',
      },
    ],
    due: [
      {
        id: 5,
        name: 'Home loan',
        month: '2026-06',
        expectedDay: 5,
        principalCents: 0,
        interestCents: 0,
      },
    ],
  };
  await server.install(page);
  await openApp(page);
});

test.describe('accounts', () => {
  test('are not in the menu until the phone is connected to the server', async ({ page }) => {
    await page.getByRole('button', { name: 'Menu' }).click();
    const nav = page.getByRole('navigation', { name: 'Pages' });
    await expect(nav.getByText('Accounts', { exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Savings' })).toHaveCount(0);
  });

  test('sit between Cashflow and Plans in the menu once connected', async ({ page }) => {
    await connect(page);
    await page.getByRole('button', { name: 'Menu' }).click();
    const nav = page.getByRole('navigation', { name: 'Pages' });
    await expect(nav.getByText('Accounts', { exact: true })).toBeVisible();
    for (const name of ['Savings', 'Investments', 'Credits']) {
      await expect(nav.getByRole('button', { name })).toBeVisible();
    }
  });

  test('show the savings with whose they are, and the target progress', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Savings');

    await expect(page.getByText('Total saved')).toBeVisible();
    await expect(page.getByText(/4\s000,00/)).toBeVisible();
    const rainy = page.getByRole('listitem').filter({ hasText: 'Rainy day' });
    await expect(rainy.getByText(/Yours/)).toBeVisible();
    await expect(rainy.getByText(/64 %/)).toBeVisible();
    const holidays = page.getByRole('listitem').filter({ hasText: 'Holidays' });
    await expect(holidays.getByText(/Household/)).toBeVisible();
    await expect(holidays.getByText(/no value yet/)).toBeVisible();
  });

  test('show the investment accounts with their instruments, and whose they are', async ({
    page,
  }) => {
    await connect(page);
    await menuTo(page, 'Investments');

    await expect(page.getByText('Total value')).toBeVisible();
    const account = page.getByRole('listitem').filter({ hasText: 'Trading212' }).first();
    await expect(account.getByText(/Yours/)).toBeVisible();
    await expect(account.getByText('VWCE')).toBeVisible();
    await expect(account.getByText(/Added 4\s000,00/)).toBeVisible();
    await expect(
      page.getByRole('listitem').filter({ hasText: 'XTB' }).getByText(/bob/),
    ).toBeVisible();
  });

  test('show the credits, and the one waiting for this month’s payment', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Credits');

    await expect(page.getByText('Still to pay')).toBeVisible();
    const loan = page.getByRole('listitem').filter({ hasText: 'Home loan' });
    await expect(loan.getByText(/34 % paid/)).toBeVisible();
    await expect(loan.getByText(/due on day 5/)).toBeVisible();
    await expect(loan.getByText('June 2026 not recorded')).toBeVisible();
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Car' }).getByText('Paid off'),
    ).toBeVisible();
  });

  test('say so when the server cannot be reached', async ({ page }) => {
    await connect(page);
    server.mode = 'down';
    await menuTo(page, 'Savings');
    await expect(page.getByRole('alert')).toContainText('The server cannot be reached.');
  });
});
