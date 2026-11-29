import { expect, type Page } from '@playwright/test';

/**
 * The day every browser test runs on. The date the app sees is fixed to it (timers
 * still run), so the real date, a midnight or a month end cannot change a result.
 */
const TEST_NOW = new Date('2026-06-15T10:00:00');

/** `YYYY-MM-DD` of the first day of the month `back` months before the test day's month. */
export function firstOfMonth(back: number): string {
  const months = TEST_NOW.getFullYear() * 12 + TEST_NOW.getMonth() - back;
  const year = Math.floor(months / 12);
  const month = String((months % 12) + 1).padStart(2, '0');
  return `${year}-${month}-01`;
}

/** Fixes the date the page sees to the test day. Call it before the page is opened. */
export async function freezeClock(page: Page): Promise<void> {
  await page.clock.setFixedTime(TEST_NOW);
}

/** Opens the app on its home screen. */
export async function openApp(page: Page): Promise<void> {
  await freezeClock(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Cashflow' })).toBeVisible();
}

/** Opens a page from the hamburger menu. */
export async function menuTo(page: Page, item: string): Promise<void> {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button', { name: item, exact: true })
    .click();
}

export interface NewMovement {
  type?: 'expense' | 'income';
  category: string;
  amount: string;
  date: string;
  note?: string;
}

/** Fills and saves the add form; starts from the home or movements page. */
export async function addMovement(page: Page, m: NewMovement): Promise<void> {
  const type = m.type ?? 'expense';
  // The home page has the type tabs; the movements page has a button for each type instead.
  const tab = page.getByRole('tab', { name: type === 'income' ? 'Incomes' : 'Expenses' });
  if ((await tab.count()) > 0) await tab.click();
  await page
    .getByRole('button', { name: type === 'income' ? 'Add income' : 'Add expense' })
    .click();
  await page.getByRole('radio', { name: m.category, exact: true }).click();
  await page.getByLabel('Amount (€)').fill(m.amount);
  await page.getByLabel('Date').fill(m.date);
  if (m.note) await page.getByLabel('Note (optional)').fill(m.note);
  await page.getByRole('button', { name: 'Save' }).click();
}

/** The text of the page with non-breaking spaces made plain, for amounts like "1 234,56 €". */
export async function pageText(page: Page): Promise<string> {
  return (await page.locator('body').innerText()).replace(/ | /g, ' ');
}
