import { expect, test, type Locator } from '@playwright/test';
import { grid, loadGraph, openPanel, pickTheme, themeButton } from './helpers';

function background(canvas: Locator): Promise<number[]> {
  return canvas.evaluate((element: HTMLCanvasElement) =>
    Array.from(element.getContext('2d')!.getImageData(0, 0, 1, 1).data.slice(0, 3)));
}

test('opens Paper by default, remembers a chosen theme and honours ?theme= for one visit', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./?theme=unknown&debug');
  await openPanel(page);
  const theme = themeButton(page);
  const canvas = page.getByRole('application');
  await expect(theme).toHaveAttribute('aria-label', 'Theme: Paper');
  await expect.poll(() => background(canvas)).toEqual([245, 239, 224]);
  await theme.click();
  await expect(page.getByRole('menuitemradio')).toHaveText(['Paper', 'Terminal', 'Amber']);
  await page.keyboard.press('Escape');
  const stored = () => page.evaluate(() => localStorage.getItem('ascii-grapher:theme'));
  await pickTheme(page, 'Amber');
  await expect.poll(() => background(canvas)).toEqual([27, 16, 6]);
  expect(new URL(page.url()).search).toBe('?theme=unknown&debug');
  expect(await stored()).toBe('amber');
  await page.goto('./?debug');
  await openPanel(page);
  await expect(theme).toHaveAttribute('aria-label', 'Theme: Amber');
  await expect.poll(() => background(canvas)).toEqual([27, 16, 6]);
  await page.goto('./?theme=terminal');
  await openPanel(page);
  await expect(theme).toHaveAttribute('aria-label', 'Theme: Terminal');
  await expect.poll(() => background(canvas)).toEqual([8, 21, 15]);
  expect(await stored()).toBe('amber');
  await page.goto('./?theme=high-contrast');
  await openPanel(page);
  await expect(theme).toHaveAttribute('aria-label', 'Theme: Amber');
  await page.evaluate(() => localStorage.clear());
  await page.goto('./');
  await openPanel(page);
  await expect(theme).toHaveAttribute('aria-label', 'Theme: Paper');
  await expect.poll(() => background(canvas)).toEqual([245, 239, 224]);
});

test('falls back to Paper without error when storage is unavailable', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Blocked', 'SecurityError'); },
    });
  });
  await page.goto('./');
  await openPanel(page);
  const theme = themeButton(page);
  const canvas = page.getByRole('application');
  await expect(theme).toHaveAttribute('aria-label', 'Theme: Paper');
  await expect.poll(() => background(canvas)).toEqual([245, 239, 224]);
  await pickTheme(page, 'Terminal');
  await expect.poll(() => background(canvas)).toEqual([8, 21, 15]);
  expect(errors).toEqual([]);
});

test('recolours paused curves without changing their geometry or the other curve', async ({ page }) => {
  const canvas = await loadGraph(page);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('textbox', { name: 'Expression 1', exact: true }).fill('y = 1');
  await page.getByRole('button', { name: 'Add expression' }).click();
  await page.getByRole('textbox', { name: 'Expression 2', exact: true }).fill('y = -1');
  await expect.poll(() => grid(canvas)).toContain('y = −1');
  const geometry = await grid(canvas);
  const hex = page.getByRole('textbox', { name: 'Custom hex colour' });
  await hex.fill('#0000FF');
  await hex.press('Enter');
  await expect.poll(() => grid(canvas)).toBe(geometry);
  await page.getByRole('button', { name: 'Select expression 1' }).click();
  await expect(page.getByRole('button', { name: 'Select expression 1' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Teal', exact: true }).click();
  await expect(hex).toHaveValue('#006960');
  await pickTheme(page, 'Terminal');
  await expect(hex).toHaveValue('#49E4DF');
  await page.getByRole('button', { name: 'Select expression 2' }).click();
  await expect(hex).toHaveValue('#0000FF');
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => {
    const { width, height } = element;
    const { data } = element.getContext('2d')!.getImageData(0, 0, width, height);
    let teal = false;
    let blue = false;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]!;
      const g = data[i + 1]!;
      const b = data[i + 2]!;
      if (i < data.length / 2 && g - r > 60 && b - r > 60) teal = true;
      if (i >= data.length / 2 && b - g > 80 && b - r > 80) blue = true;
    }
    return { teal, blue };
  })).toEqual({ teal: true, blue: true });
});

test('the theme switcher only repaints its own grapher', async ({ page }) => {
  await page.goto('tests/fixtures/two-graphers.html?theme=paper');
  const first = page.getByRole('region', { name: 'First' });
  const second = page.getByRole('region', { name: 'Second' });
  await openPanel(first);
  await pickTheme(first, 'Terminal');
  await expect.poll(() => background(first.getByRole('application'))).toEqual([8, 21, 15]);
  await expect.poll(() => background(second.getByRole('application'))).toEqual([245, 239, 224]);
});
