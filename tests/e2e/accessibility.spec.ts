import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { loadGraph, pickTheme } from './helpers';

for (const theme of ['paper', 'terminal', 'amber']) {
  test(`axe checks the compact embed controls: ${theme}`, async ({ page }) => {
    await page.goto(`./?embed=1&theme=${theme}`);
    await expect(page.getByRole('link', { name: 'Open full app' })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole('application').click();
    await expect(page.getByRole('button', { name: 'Done' })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

for (const theme of ['paper', 'terminal', 'amber']) {
  test(`axe checks the panel, sliders, range controls and inline errors: ${theme}`, async ({ page }) => {
    await loadGraph(page);
    await page.getByRole('button', { name: 'Pause' }).click();
    await pickTheme(page, theme[0]!.toUpperCase() + theme.slice(1) as 'Paper' | 'Terminal' | 'Amber');
    await expect(page.getByRole('main')).toHaveAttribute('data-theme', theme);
    await page.getByRole('button', { name: 'Add expression' }).click();
    await page.getByRole('textbox', { name: 'Expression 2' }).fill('r = 2');
    await page.getByRole('textbox', { name: 'Expression 1', exact: true }).fill('y = sin(');
    await expect(page.getByRole('status')).toContainText('column');
    await page.getByRole('button', { name: 'Saved graphs' }).click();
    await page.getByRole('textbox', { name: 'Graph name' }).fill('Draft');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Load Draft' })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
    await page.getByRole('button', { name: /^Theme:/ }).click();
    await expect(page.getByRole('menu', { name: 'Theme' })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.keyboard.press('Escape');
  });
}

test('axe checks the half-open sheet controls', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile sheet only');
  await loadGraph(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});
