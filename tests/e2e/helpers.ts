import { expect, type Locator, type Page } from '@playwright/test';

export async function openPanel(root: Page | Locator): Promise<void> {
  const toggle = root.getByRole('button', { name: 'ASCII Grapher' });
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  await expect(root.getByRole('textbox', { name: 'Expression 1', exact: true })).toBeVisible();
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
