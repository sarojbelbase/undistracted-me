/**
 * Settings, About & privacy, Memory in the real built extension.
 *
 * Needs `VITE_GOOGLE_CLIENT_ID=test bun run build` first. Runs under
 * extension.config.js.
 */
import { test, expect, chromium } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const DIST = resolve(process.cwd(), 'dist');

test('counts our new tabs and says they share one heap', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'um-memory-'));
  const context = await chromium.launchPersistentContext(dir, {
    headless: true,
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
    viewport: { width: 1280, height: 800 },
    args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`, '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const url = `chrome-extension://${worker.url().split('/')[2]}/entries/index.html`;
    const page = await context.newPage();
    await page.goto(url);
    // Past the first-run tour.
    await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('undistracted_settings') ?? '{"state":{},"version":5}');
      raw.state.quickTourSeenVersion = '99.0.0';
      raw.state.whatsNewSeenVersion = '99.0.0';
      localStorage.setItem('undistracted_settings', JSON.stringify(raw));
    });
    const open = async () => {
      // A link from outside can only open some tabs; About is one click from there.
      await page.goto(`${url}?open=profiles`);
      await page.getByRole('tab', { name: 'About & privacy' }).click();
      const group = page.locator('[data-setting="memory"]');
      await expect(group).toContainText('This tab');
      return group;
    };

    let group = await open();
    await expect(group).toContainText(/about \d+(\.\d)? MB/);
    await expect(group).toContainText(/Heap .* MB of .* MB/);
    await expect(group.locator('.settings-row', { hasText: 'All new tabs' })).toContainText('1 open');
    await expect(group.locator('.settings-row', { hasText: 'Open tabs' })).toContainText(/\d+ in 1 window/);

    for (let i = 0; i < 2; i += 1) await (await context.newPage()).goto(url);
    group = await open();
    await expect(group.locator('.settings-row', { hasText: 'All new tabs' })).toContainText('3 open');
    await expect(group.locator('.settings-row', { hasText: 'This tab' })).toContainText('shared by all 3 new tabs');
  } finally {
    await context.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
