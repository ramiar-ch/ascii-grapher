import { expect, test, type Locator } from '@playwright/test';
import { grid, loadGraph, openPanel } from './helpers';

function background(canvas: Locator): Promise<number[]> {
  return canvas.evaluate((element: HTMLCanvasElement) =>
    Array.from(element.getContext('2d')!.getImageData(0, 0, 1, 1).data.slice(0, 3)));
}

test('follows system changes until an explicit theme is chosen and restores it from the URL', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./?theme=unknown&debug');
  await openPanel(page);
  const theme = page.getByRole('combobox', { name: 'Theme' });
  const canvas = page.getByRole('application');
  await expect(theme).toHaveValue('terminal');
  await expect.poll(() => background(canvas)).toEqual([8, 21, 15]);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(theme).toHaveValue('paper');
  await expect.poll(() => background(canvas)).toEqual([245, 239, 224]);
  await theme.selectOption('amber');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => background(canvas)).toEqual([27, 16, 6]);
  expect(new URL(page.url()).searchParams.has('debug')).toBe(true);
  await page.reload();
  await openPanel(page);
  await expect(theme).toHaveValue('amber');
  await expect.poll(() => background(canvas)).toEqual([27, 16, 6]);
  await theme.selectOption('high-contrast');
  await expect.poll(() => background(canvas)).toEqual([0, 0, 0]);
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
  await page.getByRole('combobox', { name: 'Theme' }).selectOption('terminal');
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
  await first.getByRole('combobox', { name: 'Theme' }).selectOption('terminal');
  await expect.poll(() => background(first.getByRole('application'))).toEqual([8, 21, 15]);
  await expect.poll(() => background(second.getByRole('application'))).toEqual([245, 239, 224]);
});
