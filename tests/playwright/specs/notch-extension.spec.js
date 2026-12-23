/**
 * Notch inside the real built extension.
 *
 * The harness specs render the view through an open shadow root. The content
 * script attaches a CLOSED one, and that difference once made every click fold
 * the notch away before it reached a button. This spec loads `dist/` as an
 * unpacked extension and drives the live notch with real mouse input.
 *
 * Needs `bun run build` first. Runs under notch-strip.config.js.
 */

import { test, expect, chromium } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import http from 'node:http';

const DIST = resolve(process.cwd(), 'dist');
const PAGE = '<!doctype html><html><body style="height:2000px"><h1>page</h1></body></html>';

let server;
let origin;
let ctx;
let userDir;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  test.skip(!existsSync(join(DIST, 'manifest.json')), 'run `bun run build` first');
  server = http.createServer((_q, r) => {
    r.setHeader('content-type', 'text/html');
    r.end(PAGE);
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  origin = `http://127.0.0.1:${server.address().port}/`;
  userDir = mkdtempSync(join(tmpdir(), 'um-notch-'));
  ctx = await chromium.launchPersistentContext(userDir, {
    headless: true,
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
    // The last one keeps test runs off the live site and analytics: a fresh profile
    // counts as an install and opens the welcome page.
    args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`, '--host-resolver-rules=MAP *.posthog.com ~NOTFOUND, MAP *cloudflareinsights.com ~NOTFOUND, MAP undistracted.me ~NOTFOUND, MAP *.undistracted.me ~NOTFOUND'],
  });
  await getWorker();
});

test.afterAll(async () => {
  await ctx?.close();
  server?.close();
  if (userDir) rmSync(userDir, { recursive: true, force: true });
});

/** The MV3 worker idles and restarts, so never keep a handle across tests. */
async function getWorker() {
  return ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker', { timeout: 15000 }));
}

async function openPage() {
  // Hide stores the host; clear it so each test starts with a visible notch.
  await (await getWorker()).evaluate(() => chrome.storage.local.remove('notch_hidden_hosts'));
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1280, height: 720 });
  // Keep the sandbox quiet: only this server and the extension's own files load.
  await page.route(/^https?:/, (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
  await page.goto(origin);
  await expect.poll(() => page.evaluate(() => !!document.getElementById('um-notch'))).toBe(true);
  return page;
}

// Controls sit at fixed offsets from the top centre of a 1280px viewport.
const FOCUS = { x: 396, y: 26 };
const PIN = { x: 889, y: 26 };
const HIDE = { x: 604, y: 26 };
const OFF_NOTCH = { x: 5, y: 400 };

async function openStrip(page, probe = FOCUS) {
  await page.mouse.move(640, 4, { steps: 3 });
  await expect.poll(() => overNotch(page, probe)).toBe(true);
}

async function press(page, { x, y }) {
  await page.mouse.move(x, y, { steps: 6 });
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(350);
}

/**
 * Hit-testing is the oracle: the host is click-through, so a point over the
 * notch resolves to `#um-notch` (closed roots retarget to the host) and a point
 * over the page resolves to the page.
 */
const overNotch = (page, { x, y }) =>
  page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.id === 'um-notch', [x, y]);

async function menuIsOpen(page) {
  return page.evaluate(() => {
    for (let y = 70; y < 260; y += 10) {
      for (let x = 340; x < 940; x += 20) {
        if (document.elementFromPoint(x, y)?.id === 'um-notch') return true;
      }
    }
    return false;
  });
}

test('the strip opens on hover', async () => {
  const page = await openPage();
  expect(await overNotch(page, FOCUS)).toBe(false);
  await openStrip(page);
  expect(await overNotch(page, FOCUS)).toBe(true);
  await page.close();
});

test('pressing the Focus tile keeps the strip open and shows its menu', async () => {
  const page = await openPage();
  await openStrip(page);
  expect(await menuIsOpen(page)).toBe(false);
  await press(page, FOCUS);
  expect(await overNotch(page, FOCUS)).toBe(true);
  expect(await menuIsOpen(page)).toBe(true);
  await page.close();
});

test('the pin holds the strip open after the pointer leaves', async () => {
  const page = await openPage();
  await openStrip(page);
  await press(page, PIN);
  await page.mouse.move(OFF_NOTCH.x, OFF_NOTCH.y, { steps: 4 });
  await page.waitForTimeout(700);
  expect(await overNotch(page, FOCUS)).toBe(true);
  await page.close();
});

test('a press on the page folds a strip opened by clicking the tab', async () => {
  const page = await openPage();
  // A tab click pins the strip, so leaving it does not close it: only the press can.
  await press(page, { x: 640, y: 4 });
  await page.mouse.move(OFF_NOTCH.x, OFF_NOTCH.y, { steps: 4 });
  await page.waitForTimeout(600);
  expect(await overNotch(page, FOCUS)).toBe(true);
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(() => overNotch(page, FOCUS)).toBe(false);
  await page.close();
});

test('Hide removes the notch from the page', async () => {
  const page = await openPage();
  await openStrip(page);
  await press(page, HIDE);
  await expect.poll(() => page.evaluate(() => !!document.getElementById('um-notch'))).toBe(false);
  await page.close();
});

test('"Choose modules" opens settings (content scripts cannot open tabs themselves)', async () => {
  await (await getWorker()).evaluate(() =>
    chrome.storage.local.set({ notch_settings: { enabled: true, position: 'top', modules: ['tasks'] } }),
  );
  const page = await openPage();
  try {
    const choose = { x: 710, y: 25 };
    await openStrip(page, choose);
    const opened = ctx.waitForEvent('page', { timeout: 6000 });
    await press(page, choose);
    const tab = await opened;
    await expect.poll(() => tab.url()).toMatch(/entries\/index\.html$/);
    await tab.close();
  } finally {
    await (await getWorker()).evaluate(() => chrome.storage.local.remove('notch_settings'));
    await page.close();
  }
});

test('picking a Focus preset starts a timer through the service worker', async () => {
  await (await getWorker()).evaluate(() => chrome.storage.local.remove('um_notch_pomodoro'));
  const page = await openPage();
  try {
    await openStrip(page);
    await press(page, FOCUS);
    await press(page, { x: 400, y: 105 }); // first preset: 25 min
    await expect
      .poll(async () => (await (await getWorker()).evaluate(() => chrome.storage.local.get('um_notch_pomodoro'))).um_notch_pomodoro)
      .toMatchObject({ running: true, duration: 1500, owner: 'sw' });
  } finally {
    await (await getWorker()).evaluate(() => chrome.storage.local.remove('um_notch_pomodoro'));
    await page.close();
  }
});
