import { expect, test, type Page } from '@playwright/test';
import { grid, loadGraph, openPanel } from './helpers';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });

test('a copied link restores the exact paused frame without the theme or local saves', async ({ page, browser, baseURL }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (text: string) => { document.documentElement.dataset.copied = text; },
    } });
  });
  const canvas = await loadGraph(page);
  await button(page, 'Pause').click();
  await page.getByRole('combobox', { name: 'Theme' }).selectOption('amber');
  await page.getByLabel('animate a').check();
  await field(page, 'a maximum').fill('5');
  await field(page, 'a maximum').blur();
  await button(page, '+ Add expression').click();
  await field(page, 'Expression 2').fill('r = 2cos(3θ)');
  await field(page, 'θ to, expression 2').fill('pi');
  await field(page, 'θ to, expression 2').blur();
  await field(page, 'Custom hex colour').fill('#76C5FF');
  await field(page, 'Custom hex colour').press('Enter');
  await canvas.press('ArrowRight');
  await canvas.press('=');
  await button(page, 'Copy link').click();
  await expect(page.getByText('Link copied.', { exact: true })).toBeVisible();
  const link = await page.locator('html').getAttribute('data-copied');
  expect(link).toBe(page.url());
  expect(link).toMatch(/#s=[\w-]+$/);
  const snapshot = JSON.parse(Buffer.from(new URL(link!).hash.slice(3), 'base64url').toString());
  expect(snapshot.version).toBe(2);
  expect(snapshot).not.toHaveProperty('theme');
  const before = await grid(canvas);
  // A fresh context has no stored theme: the link keeps the viewer's default.
  const context = await browser.newContext({ baseURL });
  try {
    const other = await context.newPage();
    await other.goto(link!);
    await openPanel(other);
    await expect(button(other, 'Play')).toBeVisible();
    await expect(other.getByRole('combobox', { name: 'Theme' })).toHaveValue('paper');
    await expect(field(other, 'Expression 2')).toHaveValue('r = 2cos(3θ)');
    await expect(field(other, 'θ to, expression 2')).toHaveValue('pi');
    await expect(field(other, 'Custom hex colour')).toHaveValue('#76C5FF');
    await expect(other.getByLabel('animate a')).toBeChecked();
    await expect(field(other, 'a maximum')).toHaveValue('5');
    await expect.poll(() => grid(other.getByRole('application'))).toBe(before);
  } finally {
    await context.close();
  }
});

test('named graphs survive reload, rename, restore and confirmed deletion without touching other keys', async ({ page }) => {
  const canvas = await loadGraph(page);
  await page.evaluate(() => localStorage.setItem('portfolio:keep', 'unrelated'));
  await button(page, 'Pause').click();
  await field(page, 'a step').fill('0.5');
  await field(page, 'a step').blur();
  await page.getByRole('slider', { name: 'a', exact: true }).press('ArrowRight');
  await button(page, 'Saved graphs').click();
  await field(page, 'Graph name').fill('Wave');
  await button(page, 'Save').click();
  const before = await grid(canvas);
  await page.reload();
  await openPanel(page);
  // The disclosure restores its open state.
  await expect(button(page, 'Saved graphs')).toHaveAttribute('aria-expanded', 'true');
  await button(page, 'Rename Wave').click();
  await field(page, 'Graph name').fill('Wave 2');
  await button(page, 'Rename').click();
  await expect(button(page, 'Load Wave')).toHaveCount(0);
  await button(page, 'Load Wave 2').click();
  await expect.poll(() => grid(canvas)).toBe(before);
  const slider = page.getByRole('slider', { name: 'a', exact: true });
  await expect(slider).toHaveValue('1.5');
  await expect(field(page, 'a step')).toHaveValue('0.5');
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('2');
  await expect.poll(() => grid(canvas)).not.toBe(before);
  const keys = await page.evaluate(() => Object.keys(localStorage));
  expect(keys.filter((key) => key.startsWith('ascii-grapher:save:'))).toHaveLength(1);
  page.once('dialog', (dialog) => dialog.dismiss());
  await button(page, 'Delete Wave 2').click();
  await expect(button(page, 'Load Wave 2')).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await button(page, 'Delete Wave 2').click();
  await expect(button(page, 'Load Wave 2')).toHaveCount(0);
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({
    'portfolio:keep': 'unrelated',
    'ascii-grapher:saves-open': 'true',
  });
});

test('invalid links reset to a usable default and damaged saves leave edits intact', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./#s=not-valid!');
  await expect(page.getByText(/graph link is invalid/)).toBeVisible();
  const expression = field(page, 'Expression 1');
  await expect(expression).toHaveValue('y = a*sin(b*x - t)');
  await expression.fill('x^2 + y^2 = 4');
  await page.evaluate(() => localStorage.setItem('ascii-grapher:save:Broken', '{'));
  await button(page, 'Saved graphs').click();
  await button(page, 'Load Broken').click();
  await expect(page.getByText(/save is damaged/)).toBeVisible();
  await expect(expression).toHaveValue('x^2 + y^2 = 4');
  await expect.poll(() => grid(page.getByRole('application'))).toContain('x^2 + y^2 = 4');
  expect(errors).toEqual([]);
});

test('same-tab link changes discard stale controls and honour reduced motion', async ({ page }) => {
  const canvas = await loadGraph(page);
  await field(page, 'Expression 1').fill('y = k*sin(x + t)');
  await button(page, 'Copy link').click();
  const hash = new URL(page.url()).hash;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => { location.hash = '#s=bad'; });
  await expect(page.getByText(/graph link is invalid/)).toBeVisible();
  await expect(field(page, 'Expression 1')).toHaveValue('y = a*sin(b*x - t)');
  await page.evaluate((value) => { location.hash = value; }, hash);
  await expect(field(page, 'Expression 1')).toHaveValue('y = k*sin(x + t)');
  await expect(page.getByText(/graph link is invalid/)).toHaveCount(0);
  await expect(page.getByRole('slider')).toHaveCount(1);
  await expect(button(page, 'Play animation')).toBeVisible();
  await expect.poll(() => grid(canvas)).toContain('k*sin');
  const still = await grid(canvas);
  await button(page, 'Play animation').click();
  await expect.poll(() => grid(canvas)).not.toBe(still);
});

test('blocked storage and clipboard offer manual sharing instead', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
  });
  await loadGraph(page);
  await button(page, 'Saved graphs').click();
  await expect(page.getByText(/storage is unavailable/)).toBeVisible();
  await button(page, 'Copy link').click();
  await expect(field(page, 'Graph link')).toHaveValue(page.url());
  expect(page.url()).toMatch(/#s=[\w-]+$/);
});

test('quota failure during rename keeps the original save usable', async ({ page }) => {
  await loadGraph(page);
  await button(page, 'Saved graphs').click();
  await field(page, 'Graph name').fill('Original');
  await button(page, 'Save').click();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  });
  await button(page, 'Rename Original').click();
  await field(page, 'Graph name').fill('New');
  await button(page, 'Rename').click();
  await expect(page.getByText(/storage is full/)).toBeVisible();
  await button(page, 'Load Original').click();
  await expect(page.getByText('Loaded "Original".')).toBeVisible();
});
