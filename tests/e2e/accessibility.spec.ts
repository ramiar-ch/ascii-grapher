import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { loadGraph } from './helpers';

for (const theme of ['paper', 'terminal', 'amber', 'high-contrast']) {
  test(`axe checks the panel, sliders, range controls and inline errors: ${theme}`, async ({ page }) => {
    await loadGraph(page);
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.getByRole('combobox', { name: 'Theme' }).selectOption(theme);
    await expect(page.getByRole('main')).toHaveAttribute('data-theme', theme);
    await page.getByRole('button', { name: 'Add expression' }).click();
    await page.getByRole('textbox', { name: 'Expression 2' }).fill('r = 2');
    await page.getByRole('textbox', { name: 'Expression 1', exact: true }).fill('y = sin(');
    await expect(page.getByRole('status')).toContainText('column');
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  });
}
