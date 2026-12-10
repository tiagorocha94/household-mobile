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
        totalPaidCents: 5000000,
      },
      {
        id: 6,
        name: 'Car',
        status: 'paid_off',
        expectedDay: null,
        outstandingPrincipalCents: 0,
        progressPct: 100,
        lastPaymentMonth: '2026-04',
        totalPaidCents: 800000,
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
    insurance: [
      {
        id: 8,
        name: 'Car cover',
        kind: 'car',
        insurer: 'Fidelis',
        policyNumber: 'C-1',
        startMonth: '2026-01',
        endMonth: null,
        credit: 'Home loan',
        status: 'active',
        notes: '',
        paymentCount: 4,
        totalPaidCents: 15200,
        lastPaymentMonth: '2026-05',
      },
      {
        id: 9,
        name: 'Old home',
        kind: 'home',
        insurer: 'Fidelis',
        policyNumber: 'H-1',
        startMonth: '2025-01',
        endMonth: '2025-12',
        credit: null,
        status: 'ended',
        notes: '',
        paymentCount: 1,
        totalPaidCents: 24000,
        lastPaymentMonth: '2025-01',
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
    for (const name of ['Savings', 'Investments', 'Credits', 'Insurance']) {
      await expect(nav.getByRole('button', { name })).toBeVisible();
    }
  });

  test('show the savings with whose they are, and the target progress', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Savings');

    await expect(page.getByText('Total saved')).toBeVisible();
    await expect(page.getByText(/4\s000,00/)).toBeVisible();
    const mine = page.getByRole('group').filter({ hasText: 'Mine' });
    const rainy = mine.getByRole('listitem').filter({ hasText: 'Rainy day' });
    await expect(rainy.getByText(/64 %/)).toBeVisible();
    const household = page.getByRole('group').filter({ hasText: 'Household' });
    const holidays = household.getByRole('listitem').filter({ hasText: 'Holidays' });
    await expect(holidays.getByText(/no value yet/)).toBeVisible();
  });

  test('show the investment accounts with their instruments, and whose they are', async ({
    page,
  }) => {
    await connect(page);
    await menuTo(page, 'Investments');

    await expect(page.getByText('Total value')).toBeVisible();
    const mine = page.getByRole('group').filter({ hasText: 'Mine' });
    await expect(mine).toHaveAttribute('open', '');
    const account = mine.getByRole('listitem').filter({ hasText: 'Trading212' });
    await expect(account.getByRole('row', { name: /VWCE/ })).toContainText(/4\s000,00/);
    // Another person's accounts are in a group of their own, closed until opened.
    const others = page.getByRole('group').filter({ hasText: /bob/ });
    await expect(others).not.toHaveAttribute('open', '');
    await expect(others.getByText('XTB')).toBeHidden();
    await others.getByText(/bob/).first().click();
    await expect(others.getByText('XTB')).toBeVisible();
  });

  test('show the credits, and the one waiting for this month’s payment', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Credits');

    await expect(page.getByText('Still to pay')).toBeVisible();
    const loan = page.getByRole('listitem').filter({ hasText: 'Home loan' });
    await expect(loan.getByText(/34 % paid/)).toBeVisible();
    await expect(loan.getByText(/due on day 5/)).toBeVisible();
    await expect(loan.getByText('June 2026 not recorded')).toBeVisible();
    // The policy naming the loan adds its 152,00 of premiums to the real cost.
    await expect(loan.getByTestId('real-cost')).toContainText(
      /Real cost.*with.*152,00.*of insurance/,
    );
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Car' }).getByTestId('real-cost'),
    ).toHaveCount(0);
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Car' }).getByText('Paid off'),
    ).toBeVisible();
  });

  test('show the insurance policies, active and ended, with what was paid', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Insurance');

    await expect(page.getByText('Paid on insurance')).toBeVisible();
    await expect(page.getByText(/392,00/)).toBeVisible();
    const active = page.getByRole('region', { name: 'Active' });
    const car = active.getByRole('listitem').filter({ hasText: 'Car cover' });
    await expect(car.getByText(/Car · Fidelis · for Home loan/)).toBeVisible();
    await expect(car.getByText('last paid May 2026')).toBeVisible();
    const ended = page.getByRole('region', { name: 'Ended' });
    await expect(ended.getByRole('listitem').filter({ hasText: 'Old home' })).toContainText(
      'ended December 2025',
    );
  });

  test('say so when the server cannot be reached', async ({ page }) => {
    await connect(page);
    server.mode = 'down';
    await menuTo(page, 'Savings');
    await expect(page.getByRole('alert')).toContainText('The server cannot be reached.');
  });
});
