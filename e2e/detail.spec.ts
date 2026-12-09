import { expect, test, type Page } from '@playwright/test';
import { firstOfMonth, menuTo, openApp } from './helpers.ts';
import { MockServer } from './mock-server.ts';

const CODE = 'K7QD2-M9XWP';

let server: MockServer;

async function connect(page: Page): Promise<void> {
  await menuTo(page, 'Settings');
  await page.getByLabel('Enrolment code').fill(CODE);
  await page.getByRole('button', { name: 'Connect' }).click();
  await expect(page.getByText('Signed in as alice.')).toBeVisible();
  // The accounts are read once so the form knows them.
  await menuTo(page, 'Savings');
  await expect(page.getByText('Total saved')).toBeVisible();
}

/** Opens the Savings page again, which reads the accounts from the server again. */
async function readAccountsAgain(page: Page): Promise<void> {
  await menuTo(page, 'Savings');
  await expect(page.getByText('Total saved')).toBeVisible();
}

async function startExpense(page: Page, category: string, amount: string): Promise<void> {
  await menuTo(page, 'Overview');
  await page.getByRole('button', { name: 'Add expense' }).click();
  await page.getByRole('radio', { name: category, exact: true }).click();
  await page.getByLabel('Amount (€)').fill(amount);
}

const instrument = (id: number, name: string) => ({
  id,
  name,
  type: 'etf',
  allocatedCents: 0,
  currentValueCents: 0,
  lastSnapshotMonth: null,
});

test.beforeEach(async ({ page }) => {
  server = new MockServer();
  server.accounts = {
    savings: [
      {
        id: 1,
        name: 'Rainy day',
        owner: 'alice',
        targetCents: null,
        notes: '',
        balanceCents: 0,
        progressPct: 0,
        lastSnapshotMonth: null,
      },
      {
        id: 2,
        name: 'Holidays',
        owner: null,
        targetCents: null,
        notes: '',
        balanceCents: 0,
        progressPct: 0,
        lastSnapshotMonth: null,
      },
      {
        id: 9,
        name: 'Bob only',
        owner: 'bob',
        targetCents: null,
        notes: '',
        balanceCents: 0,
        progressPct: 0,
        lastSnapshotMonth: null,
      },
    ],
    entities: [
      // Written differently from the username the phone was enrolled with: still the person's own.
      { id: 3, name: 'Trading212', kind: 'broker', user: 'Alice', currentValueCents: 0 },
      { id: 4, name: 'XTB', kind: 'broker', user: 'bob', currentValueCents: 0 },
    ],
    instruments: { 3: [instrument(7, 'VWCE'), instrument(8, 'Bonds')], 4: [instrument(10, 'X')] },
    credits: [
      {
        id: 5,
        name: 'Home loan',
        status: 'active',
        expectedDay: 5,
        outstandingPrincipalCents: 1000000,
        progressPct: 0,
        lastPaymentMonth: null,
      },
    ],
    due: [],
  };
  await server.install(page);
  await openApp(page);
  await connect(page);
});

test.describe('where an expense went', () => {
  test('a savings account is picked from the ones the person can use, with an optional balance', async ({
    page,
  }) => {
    await startExpense(page, 'Savings', '200');
    const account = page.getByLabel('Savings account');
    await expect(account.getByRole('option', { name: 'Rainy day' })).toHaveCount(1);
    await expect(account.getByRole('option', { name: 'Holidays' })).toHaveCount(1);
    await expect(account.getByRole('option', { name: 'Bob only' })).toHaveCount(0);

    await account.selectOption({ label: 'Rainy day' });
    await page.getByLabel('Balance now (optional)').fill('3200');
    await page.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => [...server.movements.values()].length).toBe(1);
    expect([...server.movements.values()][0].detail).toEqual({
      savings: { accountId: 1, valueCents: 320000 },
    });
  });

  test('an objectives expense is deposited into a goal account the person can use', async ({
    page,
  }) => {
    server.goals = [
      // Written differently from the username the phone was enrolled with: still the person's own.
      { id: 21, name: 'Alice goals', owner: 'Alice', freeCents: 0, goals: [] },
      { id: 22, name: 'Bob goals', owner: 'bob', freeCents: 0, goals: [] },
      { id: 23, name: 'Household goals', freeCents: 0, goals: [] },
    ];
    await readAccountsAgain(page);
    await startExpense(page, 'Objectives', '120');
    const account = page.getByLabel('Goal account');
    await expect(account.getByRole('option', { name: 'Alice goals' })).toHaveCount(1);
    await expect(account.getByRole('option', { name: 'Household goals' })).toHaveCount(1);
    await expect(account.getByRole('option', { name: 'Bob goals' })).toHaveCount(0);

    await account.selectOption({ label: 'Household goals' });
    await page.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => server.movements.size).toBe(1);
    expect([...server.movements.values()][0].detail).toEqual({ goals: { accountId: 23 } });
  });

  test('a single goal account is selected for the person and locked', async ({ page }) => {
    server.goals = [
      { id: 22, name: 'Bob goals', owner: 'bob', freeCents: 0, goals: [] },
      { id: 23, name: 'Household goals', freeCents: 0, goals: [] },
    ];
    await readAccountsAgain(page);
    await startExpense(page, 'Objectives', '75');
    await expect(page.getByLabel('Goal account')).toBeDisabled();
    await expect(page.getByText('The only one you can use, selected for you.')).toBeVisible();
    await page.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => server.movements.size).toBe(1);
    expect([...server.movements.values()][0].detail).toEqual({ goals: { accountId: 23 } });
  });

  test('a savings expense with no account picked is kept without a detail', async ({ page }) => {
    await startExpense(page, 'Savings', '50');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => server.movements.size).toBe(1);
    expect([...server.movements.values()][0].detail).toBeUndefined();
  });

  test('an investment split may be partial, and more than the expense is refused', async ({
    page,
  }) => {
    await startExpense(page, 'Investments', '500');
    await expect(
      page.getByLabel('Investment account').getByRole('option', { name: 'XTB' }),
    ).toHaveCount(0);
    // Trading212 is the only account the person can use: selected, input disabled.
    await expect(page.getByLabel('Investment account')).toBeDisabled();
    await expect(page.getByText('The only one you can use, selected for you.')).toBeVisible();

    await page.getByRole('textbox', { name: 'Added now · VWCE' }).fill('300');
    await expect(page.getByTestId('detail-tally')).toContainText(/Assigned 300,00.* of 500,00/);
    await page.getByRole('textbox', { name: 'Value now (optional) · VWCE' }).fill('4210');

    await page.getByRole('textbox', { name: 'Added now · Bonds' }).fill('300');
    await expect(page.getByText(/add up to 100,00 € more/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();

    await page.getByRole('textbox', { name: 'Added now · Bonds' }).fill('100');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => server.movements.size).toBe(1);
    expect([...server.movements.values()][0].detail).toEqual({
      investments: {
        entityId: 3,
        lines: [
          { instrumentId: 7, amountCents: 30000, valueCents: 421000 },
          { instrumentId: 8, amountCents: 10000 },
        ],
      },
    });
  });

  test('an insurance premium is paid on a policy that has not ended', async ({ page }) => {
    server.accounts.insurance = [
      {
        id: 8,
        name: 'Car cover',
        kind: 'car',
        insurer: 'Fidelis',
        startMonth: '2026-01',
        endMonth: null,
        credit: null,
        status: 'active',
        totalPaidCents: 0,
        lastPaymentMonth: null,
      },
      {
        id: 9,
        name: 'Health',
        kind: 'health',
        insurer: 'Fidelis',
        startMonth: '2026-01',
        endMonth: null,
        credit: null,
        status: 'active',
        totalPaidCents: 0,
        lastPaymentMonth: null,
      },
      {
        id: 10,
        name: 'Old home',
        kind: 'home',
        insurer: 'Fidelis',
        startMonth: '2025-01',
        endMonth: '2025-12',
        credit: null,
        status: 'ended',
        totalPaidCents: 0,
        lastPaymentMonth: null,
      },
    ];
    await readAccountsAgain(page);
    await startExpense(page, 'Insurance', '38');
    const policy = page.getByLabel('Policy');
    await expect(policy.getByRole('option', { name: 'Old home' })).toHaveCount(0);
    await policy.selectOption({ label: 'Car cover' });
    await page.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => server.movements.size).toBe(1);
    expect([...server.movements.values()][0].detail).toEqual({ insurance: { policyId: 8 } });
  });

  test('a credit payment splits into principal and interest', async ({ page }) => {
    await startExpense(page, 'Mortgage', '300');
    await expect(page.getByLabel('Credit')).toBeDisabled();
    await page.getByLabel('Principal').fill('250');
    await page.getByLabel('Extraordinary payment').click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => server.movements.size).toBe(1);
    expect([...server.movements.values()][0].detail).toEqual({
      credit: { creditId: 5, principalCents: 25000, interestCents: 5000, extraordinary: true },
    });
  });

  test('other categories show no section', async ({ page }) => {
    await startExpense(page, 'Groceries', '10');
    await expect(page.getByTestId('detail-section')).toHaveCount(0);
  });
});

test.describe('details missing', () => {
  test('a role expense is tagged on the list until its detail is complete', async ({ page }) => {
    await startExpense(page, 'Investments', '500');
    await page.getByRole('textbox', { name: 'Added now · VWCE' }).fill('300');
    await expect(page.getByTestId('detail-missing')).toBeVisible();
    await page.getByRole('button', { name: 'Save' }).click();

    await menuTo(page, 'Movements');
    const row = page.getByRole('listitem').filter({ hasText: 'Investments' });
    await expect(row.getByText('Details missing')).toBeVisible();

    await row.getByRole('button').click();
    await page.getByRole('textbox', { name: 'Added now · Bonds' }).fill('200');
    await expect(page.getByTestId('detail-missing')).toHaveCount(0);
    await page.getByRole('button', { name: 'Save' }).click();

    await menuTo(page, 'Movements');
    await expect(page.getByText('Details missing')).toHaveCount(0);
  });

  test('a movement of another category is never tagged', async ({ page }) => {
    await startExpense(page, 'Groceries', '10');
    await page.getByRole('button', { name: 'Save' }).click();
    await menuTo(page, 'Movements');
    await expect(page.getByText('Details missing')).toHaveCount(0);
  });
});

test.describe('credit payments due', () => {
  test('the overview tells which credits wait for a payment and opens the credits', async ({
    page,
  }) => {
    await menuTo(page, 'Overview');
    await expect(page.getByTestId('credit-due')).toHaveCount(0);

    server.accounts.due = [
      {
        id: 5,
        name: 'Home loan',
        month: '2026-06',
        expectedDay: 5,
        principalCents: 0,
        interestCents: 0,
      },
    ];
    await menuTo(page, 'Savings');
    await menuTo(page, 'Overview');
    const notice = page.getByTestId('credit-due');
    await expect(notice).toContainText('A credit payment for June 2026 is not recorded');
    await expect(notice).toContainText('Home loan');
    await notice.getByRole('button', { name: 'View credits' }).click();
    await expect(page.getByText('Still to pay')).toBeVisible();
  });
});

test.describe('recurring with where it goes', () => {
  test('an account picked on a recurring movement is kept and given to what it creates', async ({
    page,
  }) => {
    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: 'Add recurring movement' }).click();
    await page.getByRole('radio', { name: 'Savings', exact: true }).click();
    await page.getByLabel('Amount (€)').fill('100');
    await page.getByLabel('First date').fill(firstOfMonth(0));
    // A recurring movement cannot know the balance, so it is not asked.
    await expect(page.getByLabel('Savings account')).toBeVisible();
    await page.getByLabel('Savings account').selectOption({ label: 'Holidays' });
    await expect(page.getByLabel('Balance now (optional)')).toHaveCount(0);
    await page.getByRole('button', { name: 'Save' }).click();

    await menuTo(page, 'Movements');
    await expect(page.getByRole('listitem').filter({ hasText: 'Savings' })).toBeVisible();
    await expect(page.getByText('Details missing')).toHaveCount(0);

    await menuTo(page, 'Recurring');
    await page.getByRole('button', { name: /Savings/ }).click();
    await expect(page.getByLabel('Savings account')).toHaveValue('2');
  });

  test('an expense not sent yet shows in the pages that read from the server, with a note', async ({
    page,
  }) => {
    await startExpense(page, 'Savings', '200');
    await page.getByLabel('Savings account').selectOption({ label: 'Rainy day' });
    // The server cannot be reached, so the movement stays unsent.
    server.mode = 'down';
    await page.getByRole('button', { name: 'Save' }).click();

    await menuTo(page, 'Savings');
    await expect(page.getByTestId('unsent-note')).toContainText('includes 1 entry not sent yet');
    const rainy = page.getByRole('listitem').filter({ hasText: 'Rainy day' });
    await expect(rainy).toContainText(/200,00/);
  });
});
