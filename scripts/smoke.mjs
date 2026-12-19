import assert from 'node:assert/strict';
import { log } from 'node:console';
import { argv } from 'node:process';
import { URL } from 'node:url';
import { chromium, expect } from '@playwright/test';

const base = new URL(argv[2] ?? 'http://127.0.0.1:4173/ascii-grapher/');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  for (const route of ['', '?embed=1']) {
    const url = new URL(route, base);
    const response = await page.goto(url.href, { waitUntil: 'networkidle' });
    assert.equal(response?.status(), 200, url.href);
    const canvas = page.getByRole('application');
    await expect(canvas).toBeVisible();
    const pixels = () => canvas.evaluate((node) => node.toDataURL());
    const before = await pixels();
    if (route) {
      await page.getByRole('button', { name: 'Rose' }).click();
      await expect(page.getByRole('textbox')).toHaveValue('r = 2cos(3theta)');
      await expect(page.getByRole('link', { name: 'Open full app' })).toHaveAttribute('href', /\/#s=[\w-]+$/);
      await expect(page.locator('.panel')).toHaveCount(0);
    } else {
      await page.getByRole('textbox', { name: 'Expression 1', exact: true }).fill('x^2 + y^2 = 4');
      await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
    }
    await expect.poll(async () => (await pixels()) !== before).toBe(true);
    assert.deepEqual(errors, []);
    log(`Passed: ${url.href}`);
  }
} finally {
  await browser.close();
}
