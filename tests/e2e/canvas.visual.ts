import { expect, test } from '@playwright/test';
import { grid, loadGraph } from './helpers';

test.use({ reducedMotion: 'reduce' });

for (const [name, source] of [['explicit', 'y = sin(x)'], ['polar', 'r = 2cos(3theta)']] as const) {
  test(`canvas: ${name}`, async ({ page }) => {
    const canvas = await loadGraph(page);
    await page.getByRole('textbox', { name: 'Expression 1' }).fill(source);
    await expect.poll(() => grid(canvas)).toContain(source.replace('theta', 'θ'));
    await page.addStyleTag({ content: '.panel, .play-overlay { visibility: hidden !important; }' });
    await expect(canvas).toHaveScreenshot(`${name}.png`);
  });
}
