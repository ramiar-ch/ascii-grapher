import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { grid, loadGraph, openPanel } from './helpers';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const separator = (page: Page) => page.getByRole('separator', { name: 'Resize sidebar' });
const panelWidth = (page: Page) => page.locator('.panel').boundingBox().then((box) => box!.width);

test('the sidebar spans the viewport height over a full-width canvas', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  await loadGraph(page);
  const viewport = page.viewportSize()!;
  const box = await page.locator('.panel').boundingBox();
  expect(box!.x).toBe(0);
  expect(box!.y).toBe(0);
  expect(Math.round(box!.height)).toBe(viewport.height);
  const canvas = await page.getByRole('application').boundingBox();
  expect(Math.round(canvas!.width)).toBe(viewport.width);
});

test('dragging the edge resizes between 280 and 560 and survives a reload', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  await loadGraph(page);
  const handle = separator(page);
  const box = await handle.boundingBox();
  const y = box!.y + box!.height / 2;
  await page.mouse.move(box!.x + box!.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(700, y, { steps: 5 });
  await expect.poll(() => panelWidth(page)).toBeGreaterThanOrEqual(559);
  await expect.poll(() => panelWidth(page)).toBeLessThanOrEqual(561);
  await page.mouse.move(100, y, { steps: 5 });
  await expect.poll(() => panelWidth(page)).toBeGreaterThanOrEqual(279);
  await expect.poll(() => panelWidth(page)).toBeLessThanOrEqual(281);
  await page.mouse.up();
  await page.reload();
  await openPanel(page);
  await expect.poll(() => panelWidth(page)).toBeGreaterThanOrEqual(279);
  await expect.poll(() => panelWidth(page)).toBeLessThanOrEqual(281);
});

test('the separator responds to keys without panning the graph', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  const canvas = await loadGraph(page);
  await button(page, 'Pause').click();
  const before = await grid(canvas);
  const handle = separator(page);
  await handle.focus();
  await handle.press('End');
  await expect.poll(() => panelWidth(page)).toBeCloseTo(560, 0);
  await handle.press('Shift+ArrowLeft');
  await expect.poll(() => panelWidth(page)).toBeCloseTo(496, 0);
  await handle.press('ArrowLeft');
  await expect.poll(() => panelWidth(page)).toBeCloseTo(480, 0);
  await handle.press('Home');
  await expect.poll(() => panelWidth(page)).toBeCloseTo(280, 0);
  await handle.press('ArrowRight');
  await expect.poll(() => panelWidth(page)).toBeCloseTo(296, 0);
  await expect(handle).toHaveAttribute('aria-valuenow', '296');
  expect(await grid(canvas)).toBe(before);
  expect(await page.evaluate(() => localStorage.getItem('ascii-grapher:sidebar-width'))).toBe('296');
});

test('collapsing leaves a thin rail that expands back to the stored width', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  await loadGraph(page);
  const toggle = button(page, 'ASCII Grapher');
  const panel = page.locator('.panel');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => panelWidth(page)).toBeGreaterThanOrEqual(39);
  await expect.poll(() => panelWidth(page)).toBeLessThanOrEqual(41);
  await expect(separator(page)).toHaveCount(0);
  await expect.poll(() => panel.locator('.panel-edge').evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && node.textContent!.startsWith('║\n');
  })).toBe(true);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(() => panelWidth(page)).toBeCloseTo(376, 0);
  await expect(separator(page)).toBeVisible();
});

test('a long list scrolls the body while the footer stays pinned', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  await loadGraph(page);
  for (let i = 0; i < 10; i++) await button(page, '+ Add expression').click();
  const body = page.locator('.panel-body');
  await expect.poll(() => body.evaluate((node) => node.scrollHeight - node.clientHeight)).toBeGreaterThan(0);
  const link = button(page, 'Copy link');
  await expect(link).toBeVisible();
  const foot = await page.locator('.panel-foot').boundingBox();
  expect(Math.round(foot!.y + foot!.height)).toBe(page.viewportSize()!.height);
  await expect.poll(() => body.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
    return node.scrollTop;
  })).toBeGreaterThan(0);
  await expect(link).toBeVisible();
});

test('the saved graphs disclosure keeps its open state across reloads', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  await loadGraph(page);
  const saved = button(page, 'Saved graphs');
  await expect(saved).toHaveAttribute('aria-expanded', 'false');
  await saved.click();
  await expect(saved).toHaveAttribute('aria-expanded', 'true');
  await page.reload();
  await openPanel(page);
  await expect(saved).toHaveAttribute('aria-expanded', 'true');
  await saved.click();
  await page.reload();
  await openPanel(page);
  await expect(saved).toHaveAttribute('aria-expanded', 'false');
});

test('axe finds no violations with the sidebar expanded or collapsed', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  await loadGraph(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await button(page, 'ASCII Grapher').click();
  await expect(button(page, 'ASCII Grapher')).toHaveAttribute('aria-expanded', 'false');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('mobile keeps the bottom sheet without a separator', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile sheet only');
  await page.goto('./');
  await expect(page.locator('.panel')).toHaveClass(/sheet/);
  await expect(separator(page)).toHaveCount(0);
  await openPanel(page);
  await expect(page.locator('.panel')).toHaveAttribute('data-position', 'half');
});
