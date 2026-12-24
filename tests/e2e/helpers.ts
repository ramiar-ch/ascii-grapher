import { expect, type Locator, type Page } from '@playwright/test';

export async function openPanel(root: Page | Locator): Promise<void> {
  const toggle = root.getByRole('button', { name: 'ASCII Grapher' });
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  await expect(root.getByRole('textbox', { name: 'Expression 1', exact: true })).toBeVisible();
}

export function themeButton(root: Page | Locator): Locator {
  return root.getByRole('button', { name: /^Theme:/ });
}

export async function pickTheme(root: Page | Locator, name: 'Paper' | 'Terminal' | 'Amber'): Promise<void> {
  await themeButton(root).click();
  await root.getByRole('menuitemradio', { name, exact: true }).click();
  await expect(root.getByRole('menu', { name: 'Theme' })).toBeHidden();
}

export function grid(canvas: Locator): Promise<string> {
  return canvas.evaluate((element: HTMLCanvasElement & { readGrid(): string }) => element.readGrid());
}

export async function loadGraph(page: Page): Promise<Locator> {
  await page.goto('./');
  await openPanel(page);
  const canvas = page.getByRole('application');
  await expect.poll(() => grid(canvas)).toContain('a*sin(b*x');
  await page.evaluate(() => document.fonts.ready);
  return canvas;
}
