import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { grid, loadGraph, openPanel, themeButton } from './helpers';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('keyboard actions follow focus and reuse the panel controls', async ({ page }) => {
  const canvas = await loadGraph(page);
  await canvas.press('Space');
  await expect(button(page, 'Play')).toBeVisible();
  const theme = themeButton(page);
  const initial = await theme.getAttribute('aria-label');
  await page.keyboard.press('t');
  await expect(theme).not.toHaveAttribute('aria-label', initial!);
  const chosen = await theme.getAttribute('aria-label');
  await page.keyboard.press('n');
  const second = page.getByRole('textbox', { name: 'Expression 2', exact: true });
  await expect(second).toBeFocused();
  await page.keyboard.type('n stl?0+-');
  await expect(second).toHaveValue('n stl?0+-');
  await expect(page.locator('.expression')).toHaveCount(2);
  await expect(theme).toHaveAttribute('aria-label', chosen!);
  await expect(button(page, 'Play')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(new URL(page.url()).hash).toBe('');
  await second.fill('y = x');
  await second.press('Escape');
  await expect(second).not.toBeFocused();
  await page.keyboard.press('s');
  const name = page.getByRole('textbox', { name: 'Graph name' });
  await expect(name).toBeFocused();
  await name.fill('Keys');
  await name.press('Enter');
  await expect(button(page, 'Load Keys')).toBeVisible();
  await name.press('Escape');
  await page.keyboard.press('l');
  await expect(page).toHaveURL(/#s=[\w-]+$/);
});

test('shortcut help is modal, closes by Escape or button and restores focus', async ({ page }) => {
  const canvas = await loadGraph(page);
  await canvas.press('?');
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Copy link');
  await expect(button(page, 'Close help')).toBeFocused();
  await page.keyboard.press('n');
  await expect(page.locator('.expression')).toHaveCount(1);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(canvas).toBeFocused();
  await button(page, 'Keyboard shortcuts').click();
  await expect(dialog).toBeVisible();
  await button(page, 'Close help').click();
  await expect(dialog).toBeHidden();
});

test('bad tokens visibly retain the last graph, even with the panel collapsed', async ({ page }) => {
  await loadGraph(page);
  const input = 'y = sin(x) + sqrrt(x)';
  const field = page.getByRole('textbox', { name: 'Expression 1', exact: true });
  await field.fill(input);
  await expect(page.locator('.expression-editor mark')).toHaveText('sqrrt');
  await expect(page.getByRole('status')).toContainText('Stale curve: y = a*sin(b*x - t)');
  await button(page, 'ASCII Grapher').click();
  await expect(page.getByText('Stale curve: 1', { exact: true })).toBeVisible();
  await openPanel(page);
  await field.fill('y = sqrt(x)');
  await expect(page.locator('mark, .stale-expression')).toHaveCount(0);
  await expect(field).not.toHaveAttribute('aria-invalid');
});

async function checkSheet(page: Page) {
  const sheet = page.locator('.panel.sheet');
  await expect(sheet).toBeVisible();
  await expect.poll(() => sheet.evaluate((panel) => {
    const small = Array.from(panel.querySelectorAll('button, input, select')).filter((node) => {
      const { width, height } = node.getBoundingClientRect();
      return width && (width < 44 || height < 44 ||
        (node.matches('input[type=text]') && parseFloat(getComputedStyle(node).fontSize) < 16));
    });
    const body = panel.querySelector('.panel-body')!;
    return { small: small.map((node) => node.outerHTML), overflow: body.scrollWidth - body.clientWidth };
  })).toEqual({ small: [], overflow: 0 });
}

test('sheet supports all three positions, camera buttons and rotation without losing edits', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('./');
  const panel = page.locator('.panel');
  await expect(panel).toHaveAttribute('data-position', 'collapsed');
  await openPanel(page);
  await expect(panel).toHaveAttribute('data-position', 'half');
  await button(page, 'Pause').click();
  await checkSheet(page);
  const canvas = page.getByRole('application');
  const field = page.getByRole('textbox', { name: 'Expression 1', exact: true });
  await field.fill('r = 2');
  await expect.poll(() => grid(canvas)).toContain('r = 2');
  const home = await grid(canvas);
  for (const label of ['Pan left', 'Pan right', 'Pan up', 'Pan down', 'Zoom in', 'Zoom out']) {
    await button(page, label).click();
    await expect.poll(() => grid(canvas)).not.toBe(home);
    await button(page, 'Reset view').click();
    await expect.poll(() => grid(canvas)).toBe(home);
  }
  const theme = themeButton(page);
  const previous = await theme.getAttribute('aria-label');
  await button(page, 'Next theme').click();
  const chosen = await theme.getAttribute('aria-label');
  expect(chosen).not.toBe(previous);
  expect(new URL(page.url()).searchParams.has('theme')).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem('ascii-grapher:theme'))).toBe(chosen!.replace('Theme: ', '').toLowerCase());
  await button(page, 'Expand sheet').click();
  await expect(panel).toHaveAttribute('data-position', 'full');
  await button(page, 'Saved graphs').click();
  await checkSheet(page);
  await page.setViewportSize({ width: isMobile ? 844 : 640, height: 360 });
  await checkSheet(page);
  await expect(field).toHaveValue('r = 2');
  await button(page, 'Half height').click();
  await expect(panel).toHaveAttribute('data-position', 'half');
  await button(page, 'ASCII Grapher').click();
  await expect(panel).toHaveAttribute('data-position', 'collapsed');
  await expect.poll(() => panel.evaluate((node) => node.getBoundingClientRect().bottom)).toBe(360);
});

test('two graphers route shortcuts only to the focused instance', async ({ page }) => {
  await page.goto('tests/fixtures/two-graphers.html');
  const first = page.getByRole('region', { name: 'First' });
  const second = page.getByRole('region', { name: 'Second' });
  await openPanel(second);
  await first.getByRole('application').press('n');
  await expect(first.getByRole('textbox', { name: 'Expression 2' })).toBeFocused();
  await expect(second.locator('.expression')).toHaveCount(1);
});

test('swiping the header snaps the sheet without changing the curve', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await page.goto('./');
  const panel = page.locator('.panel.sheet');
  const swipe = async (dy: number) => {
    const box = (await panel.locator('.panel-head').boundingBox())!;
    await page.mouse.move(box.x + 50, box.y + 30);
    await page.mouse.down();
    await page.mouse.move(box.x + 50, box.y + 30 + dy, { steps: 12 });
    await page.mouse.up();
  };
  await swipe(-90);
  await expect(panel).toHaveAttribute('data-position', 'half');
  const field = page.getByRole('textbox', { name: 'Expression 1', exact: true });
  await field.fill('x^2 + y^2 = 1');
  await swipe(-90);
  await expect(panel).toHaveAttribute('data-position', 'full');
  await swipe(90);
  await expect(panel).toHaveAttribute('data-position', 'half');
  await expect(field).toHaveValue('x^2 + y^2 = 1');
  await swipe(90);
  await expect(panel).toHaveAttribute('data-position', 'collapsed');
});
