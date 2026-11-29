import { expect, test } from '@playwright/test';
import { freezeClock, menuTo, openApp } from './helpers.ts';
import { MockServer } from './mock-server.ts';

test.describe('language', () => {
  test('follows the system language: English by default, Portuguese for a Portuguese phone', async ({
    browser,
  }) => {
    for (const [locale, tab] of [
      ['en-GB', 'Expenses'],
      ['fr-FR', 'Expenses'],
      ['pt-PT', 'Despesas'],
    ] as const) {
      const context = await browser.newContext({ locale });
      const page = await context.newPage();
      await freezeClock(page);
      await page.goto('/');
      await expect(page.getByRole('tab', { name: tab })).toBeVisible();
      await context.close();
    }
  });

  test('can be changed in Settings at once, and back to the system language', async ({ page }) => {
    await openApp(page);
    await menuTo(page, 'Settings');
    const select = page.getByLabel('Language');
    await expect(select).toHaveValue('system');
    await expect(page.getByRole('option', { name: 'System language (English)' })).toBeAttached();

    await select.selectOption('pt');
    await expect(page.getByRole('heading', { name: 'Definições' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');

    await page.getByRole('button', { name: 'Menu' }).click();
    await page
      .getByRole('navigation', { name: 'Páginas' })
      .getByRole('button', { name: 'Visão geral', exact: true })
      .click();
    await expect(page.getByRole('tab', { name: 'Despesas' })).toBeVisible();

    await page.getByRole('button', { name: 'Menu' }).click();
    await page
      .getByRole('navigation', { name: 'Páginas' })
      .getByRole('button', { name: 'Definições' })
      .click();
    await page.getByLabel('Idioma').selectOption('system');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  });

  test('shows category names in Portuguese but sends the original names', async ({ page }) => {
    const server = new MockServer();
    await server.install(page);
    await openApp(page);
    await menuTo(page, 'Settings');
    await page.getByLabel('Enrolment code').fill('K7QD2-M9XWP');
    await page.getByRole('button', { name: 'Connect' }).click();
    await expect(page.getByText('Connected to your household server.')).toBeVisible();
    await page.getByLabel('Language').selectOption('pt');
    await page.getByRole('button', { name: 'Menu' }).click();
    await page
      .getByRole('navigation', { name: 'Páginas' })
      .getByRole('button', { name: 'Visão geral', exact: true })
      .click();

    await page.getByRole('button', { name: 'Adicionar despesa' }).click();
    await expect(page.getByRole('radio', { name: 'Supermercado', exact: true })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Groceries', exact: true })).toHaveCount(0);
    await page.getByRole('radio', { name: 'Supermercado', exact: true }).click();
    await page.getByLabel('Valor (€)').fill('40');
    await page.getByLabel('Data').fill('2026-03-05');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('region', { name: 'Despesas por categoria' })).toContainText(
      'Supermercado',
    );

    await expect
      .poll(() => [...server.movements.values()].map((m) => [m.category, m.amountCents]))
      .toEqual([['Groceries', 4000]]);
  });
});
