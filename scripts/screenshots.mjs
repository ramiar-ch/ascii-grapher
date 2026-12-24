import { log } from 'node:console';
import { argv } from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { chromium, expect } from '@playwright/test';

const base = 'http://127.0.0.1:4173/ascii-grapher/';
const images = fileURLToPath(new URL('../docs/images/', import.meta.url));
const record = argv.includes('--record');
const browser = await chromium.launch();
try {
  const appContext = await browser.newContext({
    viewport: { width: 1240, height: 660 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const app = await appContext.newPage();
  await app.goto(base, { waitUntil: 'networkidle' });
  await app.getByRole('button', { name: 'Pause', exact: true }).click();
  const curves = ['r = 2.8cos(4theta)', 'r = 2.1sin(4theta)', 'x^2 + y^2 = a^2'];
  for (const [index, source] of curves.entries()) {
    if (index) await app.getByRole('button', { name: 'Add expression' }).click();
    await app.getByRole('textbox', { name: `Expression ${index + 1}`, exact: true }).fill(source);
  }
  await app.getByRole('button', { name: 'Copper' }).click();
  await expect(app.locator('input[aria-invalid="true"]')).toHaveCount(0);
  // Centre the plot in the canvas area to the right of the 376px sidebar.
  await app.mouse.move(640, 330);
  await app.mouse.down();
  await app.mouse.move(828, 330, { steps: 10 });
  await app.mouse.up();
  await app.keyboard.press('Escape');
  await app.screenshot({ path: `${images}roses.png` });
  await app.getByRole('button', { name: 'Copy link' }).click();
  await expect(app.getByRole('button', { name: 'Copy link' })).toHaveText('Copied ✓');
  const link = await app.evaluate(() => globalThis.navigator.clipboard.readText());
  const { hash } = new URL(link);
  log('roses link:', `https://ramiar-ch.github.io/ascii-grapher/${hash}`);
  await appContext.close();

  const viewport = { width: 960, height: 360 };
  const embed = await browser.newPage({
    viewport,
    reducedMotion: 'reduce',
    recordVideo: record ? { dir: 'test-results', size: viewport } : undefined,
  });
  await embed.goto(`${base}?embed=1&theme=paper&example=animated`, { waitUntil: 'networkidle' });
  const play = embed.getByRole('button', { name: 'Play animation' });
  await expect(play).toBeVisible();
  await embed.screenshot({ path: `${images}wave.png` });
  const video = embed.video();
  if (video) {
    await play.click();
    await embed.mouse.move(0, 0);
    await embed.waitForTimeout(8500);
  }
  await embed.close();
  if (video) {
    await video.saveAs('test-results/wave.webm');
    await video.delete();
  }
} finally {
  await browser.close();
}
