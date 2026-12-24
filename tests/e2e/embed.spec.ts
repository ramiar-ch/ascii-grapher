import { expect, test, type Page } from '@playwright/test';
import { grid, openPanel } from './helpers';

const fixture = 'tests/fixtures/embed-host.html';

async function host(page: Page, baseURL: string, query = '') {
  const url = new URL(fixture + query, baseURL);
  url.hostname = 'localhost';
  await page.goto(url.href);
  await expect(page.getByRole('status')).toHaveText('grapher:ready');
  return page.frameLocator('iframe');
}

// Count actual scheduled frames: unchanged pixels alone do not prove the loop stopped.
async function trackAnimation(page: Page) {
  await page.addInitScript(() => {
    if (window === window.parent) return;
    let count = 0;
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      document.documentElement.dataset.frames = String(++count);
      return request(callback);
    };
  });
}

async function hostFrames(page: Page) {
  await page.evaluate(async () => {
    for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
  });
}

test('only the allowed parent can pause, resume and retheme the frame', async ({ page, baseURL }) => {
  await trackAnimation(page);
  const frame = await host(page, baseURL!, '?theme=amber&example=animated&cross-origin');
  const canvas = frame.getByRole('application');
  expect(await canvas.evaluate(() => location.origin)).not.toBe(new URL(page.url()).origin);
  const frames = () => frame.locator('html').getAttribute('data-frames');
  await expect(frame.getByRole('main')).toHaveAttribute('data-theme', 'amber');
  const before = await grid(canvas);
  await expect.poll(() => grid(canvas)).not.toBe(before);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(frame.getByRole('button', { name: 'Paused by host' })).toBeDisabled();
  const count = await frames();
  const stopped = await grid(canvas);
  await page.getByRole('button', { name: 'Terminal' }).click();
  await expect(frame.getByRole('main')).toHaveAttribute('data-theme', 'terminal');
  // Same origin but the wrong source, plus malformed data from the actual parent.
  await canvas.evaluate(() => window.postMessage({ type: 'grapher:resume' }, location.origin));
  await page.evaluate(() => {
    const frame = document.querySelector('iframe')!;
    for (const data of [
      null, { type: 'grapher:theme', name: 'unknown' },
      { type: 'grapher:theme', name: 'high-contrast' }, { type: 'grapher:theme', name: {} },
    ]) {
      frame.contentWindow!.postMessage(data, new URL(frame.src).origin);
    }
  });
  await hostFrames(page);
  expect(await frames()).toBe(count);
  expect(await grid(canvas)).toBe(stopped);
  await expect(frame.getByRole('main')).toHaveAttribute('data-theme', 'terminal');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => grid(canvas)).not.toBe(stopped);
  await canvas.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hidden = await frames();
  await hostFrames(page);
  expect(await frames()).toBe(hidden);
  await canvas.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(frames).not.toBe(hidden);
});

test('opens Paper without ?theme= regardless of the system scheme or stored theme', async ({ page, baseURL }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    if (window === window.parent) return;
    try {
      window.localStorage.setItem('ascii-grapher:theme', 'amber');
    } catch {
      // The embed must not touch storage; this only proves it never reads it.
    }
  });
  const frame = await host(page, baseURL!, '?example=explicit');
  await expect(frame.getByRole('main')).toHaveAttribute('data-theme', 'paper');
  expect(await frame.getByRole('application').evaluate(() => localStorage.getItem('ascii-grapher:theme'))).toBe('amber');
});

test('an unlisted parent gets no ready event and cannot control the grapher', async ({ page }) => {
  await page.goto(`${fixture}?theme=paper`);
  const frame = page.frameLocator('iframe');
  const canvas = frame.getByRole('application');
  await expect(frame.getByRole('main')).toHaveAttribute('data-theme', 'paper');
  await page.getByRole('button', { name: 'Terminal' }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  const before = await grid(canvas);
  await expect.poll(() => grid(canvas)).not.toBe(before);
  await expect(frame.getByRole('main')).toHaveAttribute('data-theme', 'paper');
  await expect(page.getByRole('status')).toHaveText('Waiting for grapher:ready');
});

test('reduced motion paints on demand, then opens the edited state in a new tab', async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await trackAnimation(page);
  const frame = await host(page, baseURL!, '?theme=amber&example=polar');
  const canvas = frame.getByRole('application');
  const input = frame.getByRole('textbox');
  await expect(frame.getByRole('button', { name: 'Rose' })).toHaveAttribute('aria-pressed', 'true');
  await expect(frame.getByRole('button', { name: 'Play animation' })).toBeVisible();
  await expect(input).toHaveCount(1);
  await expect(frame.locator('.panel, dialog, select, .sharing')).toHaveCount(0);
  await frame.getByRole('button', { name: 'Circle' }).click();
  await expect.poll(() => grid(canvas)).toContain('x^2 + y^2 = 4');
  await input.fill('y = 2sin(x - t)');
  await expect.poll(() => grid(canvas)).toContain('y = 2sin(x − t)');
  await input.fill('y = bogus(x)');
  await expect(frame.locator('mark')).toHaveText('bogus');
  await expect(frame.getByRole('status')).toContainText('Stale curve: y = 2sin(x - t)');
  await input.fill('y = 2sin(x - t)');
  const initial = await grid(canvas);
  await canvas.press('ArrowRight');
  await expect.poll(() => grid(canvas)).not.toBe(initial);
  await canvas.press('?');
  await expect(frame.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(frame.getByRole('button', { name: 'Play animation' })).toBeVisible();
  expect(await frame.locator('html').getAttribute('data-frames')).toBeNull();
  const opened = page.waitForEvent('popup');
  await frame.getByRole('link', { name: 'Open full app' }).click();
  const app = await opened;
  try {
    await openPanel(app);
    const url = new URL(app.url());
    expect(url.search).toBe('');
    expect(url.hash).toMatch(/^#s=[\w-]+$/);
    const snapshot = JSON.parse(Buffer.from(url.hash.slice(3), 'base64url').toString());
    expect(snapshot.camera.cx).toBeGreaterThan(0);
    expect(snapshot.playing).toBe(false);
    await expect(app.getByRole('textbox', { name: 'Expression 1', exact: true })).toHaveValue('y = 2sin(x - t)');
    // Links no longer carry a theme: the new tab keeps its own default.
    await expect(app.getByRole('main')).toHaveAttribute('data-theme', 'paper');
    await expect(app.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  } finally {
    await app.close();
  }
  await page.bringToFront();
  const paused = await grid(canvas);
  await frame.getByRole('button', { name: 'Play animation' }).click();
  await expect.poll(() => grid(canvas)).not.toBe(paused);
});

test('wheel gestures belong to the page until activation and after release', async ({ page, baseURL, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const frame = await host(page, baseURL!, '?example=implicit');
  const canvas = frame.getByRole('application');
  await expect(frame.getByText('Click to interact')).toBeVisible();
  const wheel = () => canvas.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return node.dispatchEvent(new WheelEvent('wheel', {
      deltaY: -160, cancelable: true, bubbles: true, clientX: rect.width / 2, clientY: rect.height / 2,
    }));
  });
  const before = await grid(canvas);
  expect(await wheel()).toBe(true);
  expect(await grid(canvas)).toBe(before);
  if (isMobile) await canvas.tap();
  else {
    await canvas.hover();
    await page.mouse.wheel(0, 80);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
    expect(await grid(canvas)).toBe(before);
    await canvas.click();
  }
  await expect(frame.getByText('Click to interact')).toBeHidden();
  const position = await page.evaluate(() => scrollY);
  expect(await wheel()).toBe(false);
  await expect.poll(() => grid(canvas)).not.toBe(before);
  if (!isMobile) {
    const zoomed = await grid(canvas);
    await page.mouse.wheel(0, 80);
    await expect.poll(() => grid(canvas)).not.toBe(zoomed);
    expect(await page.evaluate(() => scrollY)).toBe(position);
  }
  await frame.getByRole('button', { name: 'Done' }).click();
  await expect(frame.getByText('Click to interact')).toBeVisible();
  expect(await wheel()).toBe(true);
});

test('controls read in the bracket vocabulary and never overflow', async ({ page, baseURL }) => {
  const frame = await host(page, baseURL!, '?example=animated');
  const marker = (name: string | RegExp) => frame.getByRole('button', { name })
    .evaluate((node) => getComputedStyle(node, '::before').content);
  for (const name of ['Cosine', 'Rose', 'Circle']) {
    expect(await marker(name)).toMatch(/^"\[ \] "/);
  }
  expect(await marker('Wave')).toMatch(/^"\[x\] "/);
  await frame.getByRole('button', { name: 'Circle' }).click();
  expect(await marker('Circle')).toMatch(/^"\[x\] "/);
  expect(await marker('Wave')).toMatch(/^"\[ \] "/);

  // The glyph lives in decorative content: the accessible name stays aria-label only.
  await frame.getByRole('button', { name: 'Pause animation' }).click();
  await expect(frame.getByRole('button', { name: 'Play animation' })).toBeVisible();
  await frame.getByRole('button', { name: 'Play animation' }).click();
  await expect(frame.getByRole('button', { name: 'Pause animation' })).toBeVisible();

  const hint = frame.locator('#embed-hint');
  await expect(hint).toBeVisible();
  expect(await hint.evaluate((node) => getComputedStyle(node).borderTopStyle)).toBe('double');

  const iframe = page.locator('iframe');
  const gap = () => ({
    play: frame.getByRole('button', { name: /animation/ }).evaluate((n) => n.getBoundingClientRect()),
    input: frame.getByRole('textbox').evaluate((n) => n.getBoundingClientRect()),
  });
  for (const width of [320, 1200]) {
    await iframe.evaluate((node, w) => { node.style.width = `${w}px`; }, width);
    await expect.poll(() => frame.getByRole('main').evaluate((node) => node.scrollWidth - node.clientWidth))
      .toBe(0);
    // The dock column must grow with the glyph: the play button never overlaps the input.
    let { play, input } = await gap();
    expect((await play).right).toBeLessThanOrEqual((await input).left + 0.5);
    await frame.getByRole('button', { name: 'Pause animation' }).click();
    ({ play, input } = await gap());
    expect((await play).right).toBeLessThanOrEqual((await input).left + 0.5);
    await frame.getByRole('button', { name: 'Play animation' }).click();
  }
});

test('the compact graph fits host widths from 320px to 1200px', async ({ page, baseURL }) => {
  const frame = await host(page, baseURL!, '?example=explicit');
  await expect(frame.getByRole('textbox')).toHaveValue('y = cos(x)');
  const canvas = frame.getByRole('application');
  const camera = async () => {
    const open = frame.getByRole('link');
    await open.dispatchEvent('contextmenu');
    const hash = new URL((await open.getAttribute('href'))!).hash;
    return JSON.parse(Buffer.from(hash.slice(3), 'base64url').toString()).camera as { halfWidth: number };
  };
  let wide = 0;
  for (const width of [1200, 640, 320]) {
    await page.locator('iframe').evaluate((element, w) => { element.style.width = `${w}px`; }, width);
    await expect.poll(() => frame.getByRole('main').evaluate((node) => {
      const { width, height } = node.getBoundingClientRect();
      const fits = [...node.querySelectorAll('a, input, button, canvas')].every((item) => {
        const rect = item.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= width + 1 && rect.bottom <= height + 1;
      });
      return { width, fits, overflow: node.scrollWidth - node.clientWidth };
    })).toEqual({ width, fits: true, overflow: 0 });
    await expect.poll(() => canvas.evaluate((node: HTMLCanvasElement) => node.width)).toBe(
      Math.round(width * await page.evaluate(() => devicePixelRatio)),
    );
    if (width === 1200) wide = (await camera()).halfWidth;
  }
  expect((await camera()).halfWidth).toBeLessThan(wide);
  await canvas.press('ArrowRight');
  await canvas.press('=');
  const adjusted = await camera();
  await page.locator('iframe').evaluate((node) => { node.style.width = '920px'; });
  await expect.poll(() => canvas.evaluate((node: HTMLCanvasElement) => node.width)).toBe(
    Math.round(920 * await page.evaluate(() => devicePixelRatio)),
  );
  expect(await camera()).toEqual(adjusted);
});
