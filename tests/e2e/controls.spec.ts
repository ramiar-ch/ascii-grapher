import { expect, test } from '@playwright/test';
import { grid, loadGraph, openPanel, pickTheme, themeButton } from './helpers';

test('theme menu: keyboard navigation picks and persists a theme without panning', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  const canvas = await loadGraph(page);
  await canvas.press('Space'); // pause so the grid is stable while keys fly
  const button = themeButton(page);
  await expect(button).toHaveAttribute('aria-label', 'Theme: Paper');
  await expect(button).toHaveAttribute('aria-haspopup', 'menu');
  await expect(button).toHaveAttribute('aria-expanded', 'false');

  await button.focus();
  await page.keyboard.press('ArrowDown');
  const menu = page.getByRole('menu', { name: 'Theme' });
  await expect(menu).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  const options = page.getByRole('menuitemradio');
  await expect(options).toHaveText(['Paper', 'Terminal', 'Amber']);
  await expect(options.nth(0)).toHaveAttribute('aria-checked', 'true');
  await expect(options.nth(0)).toBeFocused();

  const still = await grid(canvas);
  await page.keyboard.press('ArrowDown');
  await expect(options.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown'); // wraps to Paper
  await expect(options.nth(0)).toBeFocused();
  await page.keyboard.press('End');
  await expect(options.nth(2)).toBeFocused();
  expect(await grid(canvas)).toBe(still); // arrow keys stayed inside the menu

  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  await expect(button).toHaveAttribute('aria-label', 'Theme: Amber');
  await expect(button).toBeFocused();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ascii-grapher:theme'))).toBe('amber');

  await page.reload();
  await openPanel(page);
  await expect(themeButton(page)).toHaveAttribute('aria-label', 'Theme: Amber');
});

test('theme menu closes on Escape and on outside pointer without picking', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  await loadGraph(page);
  const button = themeButton(page);
  await button.click();
  await expect(page.getByRole('menu', { name: 'Theme' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu', { name: 'Theme' })).toBeHidden();
  await expect(button).toBeFocused();
  await button.click();
  await page.mouse.click(700, 400); // on the canvas, right of the sidebar
  await expect(page.getByRole('menu', { name: 'Theme' })).toBeHidden();
  await expect(button).toHaveAttribute('aria-label', 'Theme: Paper');
  // Clicking an item with the pointer selects it too.
  await pickTheme(page, 'Terminal');
  await expect(button).toHaveAttribute('aria-label', 'Theme: Terminal');
});

test('the ASCII slider track follows the range value and bounds', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  const canvas = await loadGraph(page);
  await canvas.press('Space');
  const track = page.locator('.slider-track').first();
  await expect(track).toContainText('█');
  await expect(track).toContainText('=');
  const range = page.locator('.slider-range').first();
  const before = await track.textContent();
  await range.press('End');
  await expect(track).toContainText('█]');
  await range.press('Home');
  await expect(track).toContainText('[█');
  await range.evaluate((element: HTMLInputElement) => {
    element.value = '5';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(track).toContainText('█');
  expect(await track.textContent()).not.toBe(before);
  // Dragging the transparent input moves the thumb too.
  const box = (await range.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  const dragged = await track.textContent();
  expect(dragged).toMatch(/^\[=*█-+\]$/);
  expect(dragged!.length).toBeGreaterThan(5);
});

test('the [x] checkbox toggles animate on the real input', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  await loadGraph(page); // keep playing: the sweep needs the loop running
  const animate = page.getByLabel('animate a');
  const slider = page.locator('.slider').first();
  const value = () => page.locator('input.slider-range').first().inputValue();
  const start = await value();
  await animate.check();
  await expect(animate).toBeChecked();
  await expect.poll(() => value()).not.toBe(start);
  await animate.uncheck();
  await expect(animate).not.toBeChecked();
  await expect(slider).not.toHaveClass(/animating/);
});

test('copying a link shows [ Copied ✓ ] and the announcement', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => {} },
    });
  });
  await loadGraph(page);
  const copy = page.getByRole('button', { name: 'Copy link' });
  await copy.click();
  await expect(copy).toContainText('Copied ✓');
  await expect(page.getByText('Link copied.', { exact: true })).toBeVisible();
});

test('the boxed help dialog opens with ?, lists dotted rows and closes', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  const canvas = await loadGraph(page);
  await canvas.press('Space');
  await page.keyboard.press('?');
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.shortcut-row .leader').first()).toBeAttached();
  await expect(dialog.getByRole('button', { name: 'Close help' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // Reopen from the ? button and close with the [ Close ] button.
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Close help' }).click();
  await expect(dialog).toBeHidden();
});

test('reduced motion shows a boxed Play overlay', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'Desktop sidebar only');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await loadGraph(page);
  const play = page.getByRole('button', { name: 'Play animation' });
  await expect(play).toBeVisible();
  await expect(play).toContainText('Play');
  await play.click();
  await expect(play).toBeHidden();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
});
