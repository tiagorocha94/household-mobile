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
        {
          id: 11,
          name: 'Car repair',
          targetCents: 200000,
          allocatedCents: 80000,
          balanceCents: 80000,
        },
      ],
    },
  ];
  await server.install(page);
  await openApp(page);
});

test.describe('goals', () => {
  test('is not in the menu until the phone is connected to the server', async ({ page }) => {
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('button', { name: 'Goals' })).toHaveCount(0);
  });

  test('shows the totals and the goals read from the server', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Goals');

    await expect(page.getByRole('heading', { name: 'Goals' })).toBeVisible();
    await expect(page.locator('.goals').getByText('Holidays')).toBeVisible();
    await expect(page.locator('.goals').getByText('Car repair')).toBeVisible();
    await expect(page.getByText(/^Updated today/)).toBeVisible();
    // One account: no account chips.
    await expect(page.getByRole('group', { name: 'Account' })).toHaveCount(0);
  });

  test('shows chips only when there is more than one account', async ({ page }) => {
    server.goals.push({
      id: 2,
      name: 'Holiday house',
      freeCents: 1000,
      goals: [
        { id: 20, name: 'Roof', targetCents: 100000, allocatedCents: 1000, balanceCents: 1000 },
      ],
    });
    await connect(page);
    await menuTo(page, 'Goals');

    const chips = page.getByRole('group', { name: 'Account' });
    await expect(chips).toBeVisible();
    await chips.getByRole('button', { name: 'Holiday house' }).click();
    await expect(page.locator('.goals').getByText('Roof')).toBeVisible();
    await expect(page.locator('.goals').getByText('Holidays')).toHaveCount(0);
  });

  test('keeps the last known goals when the server cannot be reached', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Goals');
    await expect(page.locator('.goals').getByText('Holidays')).toBeVisible();

    server.mode = 'down';
    await menuTo(page, 'Overview');
    await menuTo(page, 'Goals');
    await expect(page.locator('.goals').getByText('Holidays')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('The server cannot be reached.');
  });

  test('shows where the money is, adding up to the money in the accounts', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Goals');

    const section = page.getByRole('region', { name: 'Where the money is' });
    await expect(section.getByText('Holidays')).toBeVisible();
    await expect(section.getByText('Free to assign', { exact: true })).toBeVisible();
    // 2 200 + 800 saved and 650 free.
    await expect(section.getByText(/^3\s650,00\s€$/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'By account' })).toHaveCount(0);
  });

  test('lists each account only when several are added up', async ({ page }) => {
    server.goals.push({ id: 2, name: 'Holiday house', freeCents: 1000, goals: [] });
    await connect(page);
    await menuTo(page, 'Goals');
    await expect(page.getByRole('heading', { name: 'By account' })).toBeVisible();
    await page
      .getByRole('group', { name: 'Account' })
      .getByRole('button', { name: 'Holiday house' })
      .click();
    await expect(page.getByRole('heading', { name: 'By account' })).toHaveCount(0);
  });

  test('says in which month the plan runs short', async ({ page }) => {
    await connect(page);
    await menuTo(page, 'Goals');
    await page.getByRole('tab', { name: 'Money over time' }).click();

    await expect(page.getByRole('heading', { name: 'Free to assign each month' })).toBeVisible();
    await expect(page.getByText(/^Short in March 2027: 120,00/)).toBeVisible();
    await expect(page.getByText(/1\s000,00\s€ \/ month/)).toBeVisible();
  });

  test('says the plan is covered when no month runs short', async ({ page }) => {
    server.projection = [
      {
        month: '2026-12',
        depositsCents: 1,
        allocationsCents: 1,
        expensesCents: 0,
        releasedCents: 0,
        coveredCents: 0,
        balanceCents: 1,
        unallocatedCents: 5000,
        isProjection: true,
      },
    ];
    await connect(page);
    await menuTo(page, 'Goals');
    await page.getByRole('tab', { name: 'Money over time' }).click();
    await expect(
      page.getByText('The deposits cover the plan in every coming month.'),
    ).toBeVisible();
  });

  test('opens a goal with its pace, chart and numbers, and goes back to the list', async ({
    page,
  }) => {
    await connect(page);
    await menuTo(page, 'Goals');
    await page
      .locator('.goals')
      .getByRole('button', { name: /Holidays/ })
      .click();

    await expect(page.getByRole('heading', { name: 'Holidays', level: 1 })).toBeVisible();
    await expect(page.getByText('200,00 € ahead of plan')).toBeVisible();
    await expect(page.getByRole('img', { name: /^Balance against plan by month/ })).toBeVisible();
    await expect(page.getByText('Planned each month')).toBeVisible();

    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('heading', { name: 'Goals', level: 1 })).toBeVisible();
    await expect(page.locator('.goals').getByText('Car repair')).toBeVisible();
  });

  test('shows a completed goal with its closing balance and its chart', async ({ page }) => {
    server.goals[0].goals.push({
      id: 12,
      name: 'Washing machine',
      targetCents: 60000,
      allocatedCents: 60000,
      balanceCents: 0,
      closingCents: 12000,
    });
    await connect(page);
    await menuTo(page, 'Goals');
    await page.getByRole('button', { name: /Completed/ }).click();
    await page
      .locator('.goals')
      .getByRole('button', { name: /Washing machine/ })
      .click();

    await expect(page.getByRole('heading', { name: 'Washing machine', level: 1 })).toBeVisible();
    await expect(page.getByText('Closing balance')).toBeVisible();
    await expect(page.getByRole('img', { name: /^Balance against plan by month/ })).toBeVisible();
    await expect(page.getByText('Closed: 120,00 €')).toBeVisible();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await expect(page.getByText('Allocated so far')).toHaveCount(0);
  });
});
