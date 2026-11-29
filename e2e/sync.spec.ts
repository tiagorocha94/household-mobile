import { expect, test, type Page } from '@playwright/test';
import { addMovement, menuTo, openApp } from './helpers.ts';
import { MockServer } from './mock-server.ts';

const CODE = 'K7QD2-M9XWP';

async function openSettings(page: Page): Promise<void> {
  await menuTo(page, 'Settings');
  await expect(page.getByRole('heading', { name: 'Sync to household-app' })).toBeVisible();
}

/** Types a code in Settings and presses Connect. The server address is set when the app is built. */
async function connect(page: Page, code = CODE): Promise<void> {
  await openSettings(page);
  await expect(page.getByLabel('Server address')).toHaveCount(0);
  await page.getByLabel('Enrolment code').fill(code);
  await page.getByRole('button', { name: 'Connect' }).click();
}

const headline = (page: Page) => page.locator('.headline');

async function openMovements(page: Page): Promise<void> {
  await menuTo(page, 'Overview');
  await page.getByRole('button', { name: 'Movements list' }).click();
  await expect(page.getByRole('heading', { name: 'Movements', exact: true })).toBeVisible();
}

let server: MockServer;

test.beforeEach(async ({ page }) => {
  server = new MockServer();
  await server.install(page);
  await openApp(page);
});

test.describe('sync', () => {
  test('connects with a code, takes the server name and sends everything already on the phone', async ({
    page,
  }) => {
    await addMovement(page, {
      category: 'Groceries',
      amount: '12,5',
      date: '2026-03-10',
      note: 'Weekly shop',
    });
    await addMovement(page, {
      category: 'Restaurant',
      amount: '30',
      date: '2026-01-05',
      note: 'Old lunch',
    });
    expect(server.requests).toBe(0);

    await connect(page);

    await expect(headline(page)).toHaveText('Everything is sent.');
    await expect(page.getByText('Connected to your household server.')).toBeVisible();
    expect([...server.movements.values()].map((m) => m.description).sort()).toEqual([
      'Old lunch',
      'Weekly shop',
    ]);
    expect(
      [...server.movements.values()].find((m) => m.description === 'Weekly shop'),
    ).toMatchObject({
      category: 'Groceries',
      date: '2026-03-10',
      amountCents: 1250,
    });
    // The name comes from the server and is shown in the Sync section.
    await expect(page.getByText('Signed in as alice.')).toBeVisible();
    await menuTo(page, 'Overview');
    await expect(page.getByText('Alice', { exact: true })).toBeVisible();
    await openSettings(page);
    await expect(page.getByText(/^Last sync: /)).toBeVisible();
  });

  test('says what is wrong with the code, and stays disconnected', async ({ page }) => {
    await openSettings(page);
    await page.getByLabel('Enrolment code').fill('WRONG-CODE1');
    await page.getByRole('button', { name: 'Connect' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'That code is wrong, already used or expired',
    );

    await page.getByLabel('Enrolment code').fill('');
    await page.getByRole('button', { name: 'Connect' }).click();
    await expect(page.getByRole('alert')).toHaveText('Type the enrolment code.');

    await expect(page.getByRole('button', { name: 'Disconnect' })).toHaveCount(0);
    await expect(page.getByText(/Signed in as/)).toHaveCount(0);
    expect(server.movements.size).toBe(0);
  });

  test('keeps changes made while the server is off and sends each once when it is back', async ({
    page,
  }) => {
    await connect(page);
    await expect(headline(page)).toHaveText('Everything is sent.');

    server.mode = 'down';
    await menuTo(page, 'Overview');
    await addMovement(page, {
      category: 'Groceries',
      amount: '10',
      date: '2026-03-10',
      note: 'One',
    });
    await addMovement(page, { category: 'Water', amount: '20', date: '2026-03-11', note: 'Two' });
    await openSettings(page);
    await page.getByRole('button', { name: 'Sync now' }).click();
    await expect(headline(page)).toHaveText('The server cannot be reached.');
    await expect(
      page.getByText('2 waiting to be sent. Press "Sync now" when it is back.'),
    ).toBeVisible();
    expect(server.movements.size).toBe(0);
    // A save asks for a sync a second later; after that, nothing tries again by itself.
    await page.waitForTimeout(1500);
    const requests = server.requests;
    await page.waitForTimeout(2500);
    expect(server.requests).toBe(requests);

    server.mode = 'up';
    await page.getByRole('button', { name: 'Sync now' }).click();
    await expect(headline(page)).toHaveText('Everything is sent.');
    expect([...server.movements.values()].map((m) => m.description).sort()).toEqual(['One', 'Two']);
    expect([...server.timesSent().values()]).toEqual([1, 1]);
  });

  test('tells a server problem and sends again once it is fixed', async ({ page }) => {
    await connect(page);
    await expect(headline(page)).toHaveText('Everything is sent.');
    server.mode = 'error';
    await menuTo(page, 'Overview');
    await addMovement(page, {
      category: 'Groceries',
      amount: '10',
      date: '2026-03-10',
      note: 'One',
    });
    await openSettings(page);
    await page.getByRole('button', { name: 'Sync now' }).click();
    await expect(headline(page)).toHaveText('The server had a problem (error 500).');

    server.mode = 'up';
    await page.getByRole('button', { name: 'Sync now' }).click();
    await expect(headline(page)).toHaveText('Everything is sent.');
    expect(server.movements.size).toBe(1);
  });

  test('sends an edit and a delete made after the movement was sent', async ({ page }) => {
    await addMovement(page, {
      category: 'Restaurant',
      amount: '30',
      date: '2026-03-12',
      note: 'Lunch',
    });
    await connect(page);
    await expect(headline(page)).toHaveText('Everything is sent.');
    expect([...server.movements.values()][0].amountCents).toBe(3000);

    await openMovements(page);
    await page.getByRole('button', { name: /Lunch/ }).click();
    await page.getByLabel('Amount (€)').fill('31,5');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => [...server.movements.values()][0]?.amountCents).toBe(3150);
    expect(server.movements.size).toBe(1);

    await page.getByRole('button', { name: /Lunch/ }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Yes, delete' }).click();
    // The delete waits for the Undo bar to go away, so the server is told only after that.
    expect(server.movements.size).toBe(1);
    await expect.poll(() => server.movements.size, { timeout: 15_000 }).toBe(0);
  });

  test('sends an old movement that is changed after newer ones were sent, and only that one', async ({
    page,
  }) => {
    await addMovement(page, {
      category: 'Groceries',
      amount: '10',
      date: '2026-01-05',
      note: 'Old one',
    });
    await addMovement(page, {
      category: 'Groceries',
      amount: '20',
      date: '2026-03-12',
      note: 'New one',
    });
    await connect(page);
    await expect(headline(page)).toHaveText('Everything is sent.');
    const sentBefore = server.batches.length;

    await openMovements(page);
    // The movements page lists March; go back to January to reach the old one.
    await page.getByRole('button', { name: 'Previous month' }).click();
    await page.getByRole('button', { name: 'Previous month' }).click();
    await page.getByRole('button', { name: /Old one/ }).click();
    await page.getByLabel('Amount (€)').fill('11');
    await page.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => server.batches.length).toBe(sentBefore + 1);
    expect(server.batches.at(-1)).toHaveLength(1);
    const byNote = Object.fromEntries(
      [...server.movements.values()].map((m) => [m.description, m.amountCents]),
    );
    expect(byNote).toEqual({ 'Old one': 1100, 'New one': 2000 });
  });

  test('marks a movement the server refuses and still sends the rest', async ({ page }) => {
    server.refuseNote = 'Refused';
    await addMovement(page, {
      category: 'Groceries',
      amount: '10',
      date: '2026-03-10',
      note: 'Fine',
    });
    await addMovement(page, {
      category: 'Groceries',
      amount: '20',
      date: '2026-03-11',
      note: 'Refused',
    });
    await connect(page);

    await expect(headline(page)).toHaveText('Everything is sent.');
    await expect(page.getByRole('alert')).toHaveText(
      '1 not accepted by the server. First reason: unknown category',
    );
    expect([...server.movements.values()].map((m) => m.description)).toEqual(['Fine']);
  });

  test('asks to connect again when the server revokes the phone, then sends what waited', async ({
    page,
  }) => {
    await connect(page);
    await expect(headline(page)).toHaveText('Everything is sent.');

    server.mode = 'revoked';
    await menuTo(page, 'Overview');
    await addMovement(page, {
      category: 'Groceries',
      amount: '10',
      date: '2026-03-10',
      note: 'While revoked',
    });
    await openSettings(page);
    await expect(headline(page)).toHaveText(
      'The server no longer accepts this phone. Connect again with a new code.',
    );
    expect(server.movements.size).toBe(0);

    server.issueCode('NEW-CODE-1', 'token-2');
    await page.getByLabel('Enrolment code').fill('NEW-CODE-1');
    await page.getByRole('button', { name: 'Connect' }).click();
    await expect(headline(page)).toHaveText('Everything is sent.');
    expect([...server.movements.values()].map((m) => m.description)).toEqual(['While revoked']);
  });

  test('disconnecting keeps the changes waiting and forgets the name', async ({ page }) => {
    await connect(page);
    await expect(headline(page)).toHaveText('Everything is sent.');

    await page.getByRole('button', { name: 'Disconnect' }).click();
    await expect(page.getByText(/Changes not sent yet stay on this phone/)).toBeVisible();
    await page.getByRole('button', { name: 'Yes, disconnect' }).click();
    await expect(page.getByLabel('Enrolment code')).toBeVisible();
    await expect(page.getByText(/Signed in as/)).toHaveCount(0);
    await menuTo(page, 'Overview');
    await expect(page.getByText('Alice', { exact: true })).toHaveCount(0);

    const requests = server.requests;
    await menuTo(page, 'Overview');
    await addMovement(page, {
      category: 'Groceries',
      amount: '10',
      date: '2026-03-10',
      note: 'Offline',
    });
    await page.waitForTimeout(1500);
    expect(server.requests).toBe(requests);

    server.issueCode('AGAIN-0001', 'token-3');
    await connect(page, 'AGAIN-0001');
    await expect(headline(page)).toHaveText('Everything is sent.');
    expect([...server.movements.values()].map((m) => m.description)).toEqual(['Offline']);
  });

  test('never contacts the server before the phone is connected', async ({ page }) => {
    await addMovement(page, {
      category: 'Groceries',
      amount: '10',
      date: '2026-03-10',
      note: 'Local',
    });
    await page.waitForTimeout(1500);
    await openSettings(page);
    expect(server.requests).toBe(0);
    await expect(page.getByLabel('Enrolment code')).toBeVisible();
  });
});
