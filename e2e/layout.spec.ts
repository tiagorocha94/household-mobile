import { expect, test, type Page } from '@playwright/test';
import { addMovement, menuTo, openApp } from './helpers.ts';

// A narrow screen or a large system font (simulated by a bigger root font size) is where a long category name used to
// push the percentage and the amount to the left and cut off the arrow.
test.use({ viewport: { width: 360, height: 700 } });

test('a long category name is cut with an ellipsis and the lines stay aligned', async ({
  page,
}) => {
  await openApp(page);
  await addMovement(page, { category: 'Miscellaneous', amount: '12,50', date: '2026-03-10' });
  await addMovement(page, { category: 'Water', amount: '7,50', date: '2026-03-11' });

  // Now make the text large, as a large system font would.
  await page.addStyleTag({ content: 'html { font-size: 20px; }' });

  const region = page.getByRole('region', { name: 'Expenses by category' });
  const rows = region.getByRole('button');
  // Every active category is listed; the two with amounts come first.
  await expect(rows.first()).toBeVisible();

  const edges = await rows.evaluateAll((buttons) =>
    buttons.slice(0, 2).map((b) => {
      const amount = [...b.querySelectorAll('span')].find((s) => s.className.includes('amount'))!;
      const arrow = b.lastElementChild!.getBoundingClientRect();
      const name = [...b.querySelectorAll('span')].find((s) => s.className.includes('name'))!;
      return {
        amountRight: Math.round(amount.getBoundingClientRect().right),
        amountLeft: Math.round(amount.getBoundingClientRect().left),
        arrowRight: Math.round(arrow.right),
        nameClipped: name.scrollWidth > name.clientWidth,
      };
    }),
  );
  // Same place on every line, and the arrow is inside the screen.
  expect(edges[0].amountRight).toBe(edges[1].amountRight);
  expect(edges[0].amountLeft).toBe(edges[1].amountLeft);
  for (const e of edges) expect(e.arrowRight).toBeLessThanOrEqual(360);
  // The long name is cut (the first line is the larger amount).
  expect(edges[0].nameClipped).toBe(true);

  await menuTo(page, 'Movements');
  await expect(page.getByRole('button', { name: /Miscellaneous/ })).toBeVisible();
});

test('the add forms do not run past the screen at a very large font', async ({ page }) => {
  await openApp(page);
  await page.addStyleTag({ content: 'html { font-size: 28px; }' });

  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );

  await page.getByRole('button', { name: 'Add expense' }).click();
  await expect(page.getByRole('radio', { name: 'Miscellaneous', exact: true })).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);
  // Every category button stays inside the screen.
  const right = await page
    .getByRole('radio')
    .evaluateAll((all) => Math.max(...all.map((r) => r.getBoundingClientRect().right)));
  expect(right).toBeLessThanOrEqual(360);

  await page.getByRole('button', { name: 'Cancel' }).click();
  await menuTo(page, 'Recurring');
  await page.getByRole('button', { name: 'Add recurring movement' }).click();
  await expect(page.getByRole('radio', { name: 'Miscellaneous', exact: true })).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);
});

/** What sticks out of the 360 px wide screen, as a list of short descriptions. */
function outsideTheScreen(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) {
      found.push('the page scrolls sideways');
      // Name what reaches furthest, to find the cause.
      const wide = [...document.querySelectorAll('body *')]
        .filter((el) => el.getBoundingClientRect().right > 361)
        .slice(0, 3);
      for (const el of wide)
        found.push(
          `  sticks out: <${el.tagName.toLowerCase()} class="${el.getAttribute('class') ?? ''}">`,
        );
    }
    for (const el of document.querySelectorAll('button, input, textarea, h1, h2, label, p')) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      if (box.right > 361 || box.left < -1) {
        const text = (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30);
        found.push(
          `${el.tagName.toLowerCase()} "${text}" (${Math.round(box.left)}–${Math.round(box.right)})`,
        );
      }
    }
    return found;
  });
}

test('every screen stays inside the screen at a very large font', async ({ page }) => {
  await openApp(page);
  await addMovement(page, { category: 'Miscellaneous', amount: '12,50', date: '2026-03-10' });
  await addMovement(page, {
    type: 'income',
    category: 'Meal Allowance',
    amount: '1850,00',
    date: '2026-03-05',
    note: 'A long note that has to wrap or be cut instead of pushing the amount away',
  });
  await menuTo(page, 'Recurring');
  await page.getByRole('button', { name: 'Add recurring movement' }).click();
  await page.getByRole('radio', { name: 'Transportation', exact: true }).click();
  await page.getByLabel('Amount (€)').fill('750');
  await page.getByLabel('First date').fill('2999-01-15');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: /Transportation/ })).toBeVisible();

  await page.addStyleTag({ content: 'html { font-size: 28px; }' });

  const outside = () => outsideTheScreen(page);

  const screens: [string, () => Promise<void>][] = [
    ['overview', () => menuTo(page, 'Overview')],
    ['movements', () => menuTo(page, 'Movements')],
    ['recurring', () => menuTo(page, 'Recurring')],
    ['graphs', () => menuTo(page, 'Graphs')],
    ['categories', () => menuTo(page, 'Categories')],
    ['settings', () => menuTo(page, 'Settings')],
  ];
  const problems: Record<string, string[]> = {};
  const check = async (name: string) => {
    const found = await outside();
    if (found.length > 0) problems[name] = found;
  };
  for (const [name, open] of screens) {
    await open();
    await check(name);
  }

  // The recurring form, with its folded options open.
  await menuTo(page, 'Recurring');
  await page.getByRole('button', { name: /Transportation/ }).click();
  await page.getByRole('button', { name: /More options/ }).click();
  await check('recurring form');
  await page.getByRole('button', { name: 'Back' }).click();

  // The menu itself, and the two sheets of the movements page.
  await page.getByRole('button', { name: 'Menu' }).click();
  await check('menu');
  await page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button', { name: 'Movements', exact: true })
    .click();
  await page.getByRole('button', { name: /^Filter/ }).click();
  await check('filter sheet');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: /^Sort/ }).click();
  await check('sort sheet');

  // Every screen at once, so one run shows all that needs fixing.
  expect(problems).toEqual({});
});

test('the empty states fit the screen at a very large font', async ({ page }) => {
  await openApp(page);
  await page.addStyleTag({ content: 'html { font-size: 28px; }' });
  const problems: Record<string, string[]> = {};
  const check = async (name: string) => {
    const found = await outsideTheScreen(page);
    if (found.length > 0) problems[name] = found;
  };

  await expect(page.getByTestId('empty-state')).toBeVisible();
  await check('overview, expenses');
  await page.getByRole('tab', { name: 'Incomes' }).click();
  await check('overview, incomes');
  await menuTo(page, 'Recurring');
  await expect(page.getByTestId('empty-state')).toBeVisible();
  await check('recurring');

  expect(problems).toEqual({});
});
