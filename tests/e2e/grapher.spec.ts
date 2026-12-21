import { expect, test } from '@playwright/test';
import { grid, loadGraph, openPanel } from './helpers';

test('draws a moving wave, pauses it and preserves a valid graph through an error', async ({ page }) => {
  const canvas = await loadGraph(page);
  const first = await grid(canvas);
  await expect.poll(() => grid(canvas)).not.toBe(first);
  await page.getByRole('button', { name: 'Pause' }).click();
  const stopped = await grid(canvas);
  const amplitude = page.getByRole('slider', { name: 'a', exact: true });
  await amplitude.press('ArrowRight');
  await expect.poll(() => grid(canvas)).not.toBe(stopped);
  const valid = await grid(canvas);
  const expression = page.getByRole('textbox', { name: 'Expression 1' });
  await expression.fill('y = sin(');
  await expect(page.getByRole('status')).toContainText('column');
  await expect(expression).toHaveAttribute('aria-invalid', 'true');
  expect(await grid(canvas)).toBe(valid);
  await expression.fill('y = x^2');
  await expect.poll(() => grid(canvas)).toContain('y = x^2');
  await expect(page.getByRole('slider')).toHaveCount(0);
});

for (const [source, symbol] of [['(2cos(s), 2sin(s))', 's'], ['r = 2', 'θ']] as const) {
  test(`${symbol} bounds change the drawn circle into its upper half`, async ({ page }) => {
    const canvas = await loadGraph(page);
    await page.getByRole('textbox', { name: 'Expression 1' }).fill(source);
    const bound = page.getByLabel(`${symbol} to, expression 1`);
    await expect(bound).toHaveValue('2pi');
    // Ignore the two label rows and the cells touching the horizontal axis.
    const halves = async () => {
      const rows = (await grid(canvas)).split('\n');
      const middle = Math.floor(rows.length / 2);
      const hasStroke = (row: string) => /[.:\-=+*#%@]/.test(row);
      return [rows.slice(0, middle - 1).some(hasStroke), rows.slice(middle + 2, -2).some(hasStroke)];
    };
    await expect.poll(() => grid(canvas)).toContain(source);
    await expect.poll(halves).toEqual([true, true]);
    await bound.fill('pi');
    await bound.blur();
    await expect.poll(halves).toEqual([true, false]);
    await page.getByRole('button', { name: 'Add expression' }).click();
    await page.getByRole('textbox', { name: 'Expression 2' }).fill('y = x');
    await page.getByRole('button', { name: 'Remove expression 2' }).click();
    await expect(bound).toHaveValue('pi');
    await expect.poll(halves).toEqual([true, false]);
  });
}

test('implicit equations draw both branches, use sliders and animate without range controls', async ({ page }) => {
  const canvas = await loadGraph(page);
  const input = page.getByRole('textbox', { name: 'Expression 1', exact: true });
  await input.fill('r = 2');
  await expect(page.getByLabel('θ to, expression 1')).toBeVisible();
  await input.fill('x^2+y^2=a^2');
  await expect(page.locator('.expression-range')).toBeHidden();
  await expect.poll(() => grid(canvas)).toContain('x^2+y^2=a^2');
  const unit = await grid(canvas);
  const radius = page.getByRole('slider', { name: 'a', exact: true });
  await page.getByLabel('a step').fill('1');
  await page.getByLabel('a step').blur();
  await radius.press('ArrowRight');
  await expect.poll(() => grid(canvas)).not.toBe(unit);
  const circle = (await grid(canvas)).split('\n');
  const centre = Math.floor(circle[0]!.length / 2);
  const onAxis = circle.map((row) => row[centre]).join('');
  expect(onAxis).toMatch(/[.:\-=+*#%@].*┼.*[.:\-=+*#%@]/);
  await input.fill('x^2+y^2=a^2+sin(t)');
  await expect.poll(() => grid(canvas)).toContain('sin(t)');
  const moving = await grid(canvas);
  await expect.poll(() => grid(canvas)).not.toBe(moving);
});

test('pans and zooms the focused graph and resets the original grid', async ({ page, isMobile }) => {
  const canvas = await loadGraph(page);
  await page.getByRole('textbox', { name: 'Expression 1' }).fill('y = sin(x)');
  const toggle = page.getByRole('button', { name: 'ASCII Grapher' });
  if (isMobile) await toggle.tap();
  else await toggle.click();
  await expect.poll(() => grid(canvas)).toContain('y = sin(x)');
  const home = await grid(canvas);
  await canvas.press('ArrowRight');
  await expect.poll(() => grid(canvas)).not.toBe(home);
  await canvas.press('0');
  await expect.poll(() => grid(canvas)).toBe(home);
  await canvas.press('=');
  await expect.poll(() => grid(canvas)).not.toBe(home);
  // The collapsed rail hides the head buttons; the collapsed sheet keeps them.
  if (!isMobile) await toggle.click();
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect.poll(() => grid(canvas)).toBe(home);
});

test('two graphers keep independent controls, clocks and canvases', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('tests/fixtures/two-graphers.html');
  const first = page.getByRole('region', { name: 'First' });
  const second = page.getByRole('region', { name: 'Second' });
  await openPanel(first);
  await openPanel(second);
  const a = first.getByRole('application');
  const b = second.getByRole('application');
  await expect.poll(() => grid(b)).toContain('a*sin(b*x');
  const still = await grid(b);
  await first.getByRole('textbox', { name: 'Expression 1' }).fill('y = a*x');
  await expect.poll(() => grid(a)).toContain('y = a*x');
  const line = await grid(a);
  expect(await grid(b)).toBe(still);
  await second.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => grid(b)).not.toBe(still);
  expect(await grid(a)).toBe(line);
  const ids = await page.locator('[id]').evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(new Set(ids).size).toBe(ids.length);
});
