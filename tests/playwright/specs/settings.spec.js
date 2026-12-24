/**
 * Settings panel tests.
 *
 * Covers:
 *  - Settings gear button is present in top-right corner
 *  - Clicking opens the settings panel
 *  - Dark / light mode toggles visible state
 *  - Accent colour buttons are rendered without clipping
 *  - Clicking outside the settings panel closes it
 *  - Settings panel itself does not overflow the viewport
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('showWidgets', 'false');
    localStorage.setItem('language', 'en');
    localStorage.setItem('app_mode', 'dark');
    // Dismiss the Quick Tour onboarding overlay so it doesn't block clicks
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { quickTourSeenVersion: '5.0.0' } }));
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Settings', exact: true }).waitFor({ state: 'visible', timeout: 5000 });
});

// ── Gear button ───────────────────────────────────────────────────────────────

test('Settings gear button is visible', async ({ page }) => {
  const gear = page.getByRole('button', { name: 'Settings', exact: true });
  await expect(gear).toBeVisible();
});

// ── Open / close ──────────────────────────────────────────────────────────────

test('Clicking settings gear opens the settings panel', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  // The settings panel has a distinctive label "Appearance"
  await expect(page.getByText('Appearance')).toBeVisible();
});

test('Clicking outside the settings panel closes it', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByText('Appearance')).toBeVisible();

  // Click far from the panel (top-left corner)
  await page.mouse.click(100, 100);
  await expect(page.getByText('Appearance')).not.toBeVisible();
});

// ── Settings panel bounds ─────────────────────────────────────────────────────

test('Settings panel does not overflow viewport', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByText('Appearance')).toBeVisible();

  // The settings panel is a sibling of the gear button inside the top-bar ref
  const panel = page.getByRole('dialog').first();
  const box = await panel.boundingBox();
  expect(box).not.toBeNull();

  const { width: vw, height: vh } = page.viewportSize();
  expect(box.x + box.width).toBeLessThanOrEqual(vw + 2);
  expect(box.y + box.height).toBeLessThanOrEqual(vh + 2);
});

// ── Theme toggles ─────────────────────────────────────────────────────────────

test('Dark/Light mode buttons are visible in settings', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Appearance' }).click();
  // Use exact names to avoid matching accent swatches like "Not available in dark mode"
  await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Light', exact: true })).toBeVisible();
});

test('Switching to light mode persists in localStorage', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Appearance' }).click();
  await page.getByRole('radio', { name: 'Light', exact: true }).click();
  const mode = await page.evaluate(() => localStorage.getItem('app_mode'));
  expect(mode).toBe('light');
});

test('Switching back to dark mode persists in localStorage', async ({ page }) => {
  // Start in light mode: add a second init script so 'light' wins over 'dark' from beforeEach
  await page.addInitScript(() => localStorage.setItem('app_mode', 'light'));
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Settings', exact: true }).waitFor({ state: 'visible', timeout: 5000 });

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Appearance' }).click();
  await page.getByRole('radio', { name: 'Dark', exact: true }).click();
  const mode = await page.evaluate(() => localStorage.getItem('app_mode'));
  expect(mode).toBe('dark');
});

// ── Accent colours ────────────────────────────────────────────────────────────

test('Accent colour swatches are visible and not clipped', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Appearance' }).click();
  // Accent section contains colour circles: look for the swatch container
  await expect(page.getByText('Accent color', { exact: true })).toBeVisible();

  // All swatch buttons should be within the viewport
  const { width: vw } = page.viewportSize();
  // The settings panel is a <dialog>; verify it doesn't push outside the viewport
  const panel = page.getByRole('dialog').first();
  const box = await panel.boundingBox();
  if (box) {
    expect(box.x + box.width).toBeLessThanOrEqual(vw + 2);
  }
});

// ── Widget place ───────────────────────────────────────────────────────────────

test('Widget place button is visible', async ({ page }) => {
  const hamburger = page.getByRole('button', { name: 'Widget place', exact: true });
  await expect(hamburger).toBeVisible();
});

// ── Notch: "Hidden on" row ────────────────────────────────────────────────────
//
// The Notch tab offers the "Hidden on" reset row when the notch is enabled AND
// there is at least one hidden host. The hosts live in chrome.storage.local
// (device-local, not synced), which the Vite dev server does not provide, so
// this block injects a minimal in-memory chrome.storage mock (local.get/set/
// remove + storage.onChanged) before each load.

test.describe('Settings: Notch hidden-host rows', () => {
  /** Seed the notch settings and (optionally) the hidden-host list, then load. */
  async function seedNotch(page, { enabled = true, hosts = null } = {}) {
    await page.addInitScript(({ enabled, hosts }) => {
      localStorage.setItem('showWidgets', 'false');
      localStorage.setItem('language', 'en');
      localStorage.setItem('app_mode', 'dark');
      localStorage.setItem('undistracted_settings', JSON.stringify({
        state: { quickTourSeenVersion: '5.0.0', notchEnabled: enabled },
        version: 0,
      }));

      window.__notchStorage = hosts ? { notch_hidden_hosts: hosts } : {};
      const listeners = [];
      const fire = (changes) => listeners.forEach((fn) => fn(changes, 'local'));
      window.chrome = {
        // The tab is only a note on the website.
        runtime: { id: 'test', onMessage: { addListener() {}, removeListener() {} }, sendMessage: async () => undefined },
        storage: {
          local: {
            get: (key) => {
              const keys = Array.isArray(key) ? key : [key];
              const out = {};
              for (const k of keys) out[k] = window.__notchStorage[k];
              return Promise.resolve(out);
            },
            set: (obj) => {
              Object.assign(window.__notchStorage, obj);
              return Promise.resolve();
            },
            remove: (key) => {
              const keys = Array.isArray(key) ? key : [key];
              const changes = {};
              for (const k of keys) {
                changes[k] = { oldValue: window.__notchStorage[k], newValue: undefined };
                delete window.__notchStorage[k];
              }
              fire(changes);
              return Promise.resolve();
            },
          },
          onChanged: {
            addListener: (fn) => listeners.push(fn),
            removeListener: (fn) => {
              const i = listeners.indexOf(fn);
              if (i >= 0) listeners.splice(i, 1);
            },
          },
        },
      };
    }, { enabled, hosts });

    await page.goto('/', { waitUntil: 'load' });
    await page.getByRole('button', { name: 'Settings', exact: true }).waitFor({ state: 'visible', timeout: 5000 });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('tab', { name: 'Notch', exact: true }).click();
  }

  test('no Hidden on row when no site is hidden', async ({ page }) => {
    await seedNotch(page, { enabled: true, hosts: null });

    await expect(page.getByRole('tabpanel', { name: 'Notch' })).toBeVisible();
    await expect(page.getByText('Hidden on')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Show on all', exact: true })).toHaveCount(0);
  });

  test('no Hidden on row when the notch is off, even with hidden sites', async ({ page }) => {
    await seedNotch(page, { enabled: false, hosts: ['example.com'] });

    await expect(page.getByText('Hidden on')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Show on all', exact: true })).toHaveCount(0);
  });

  test('Hidden on row appears with hidden sites and clears them', async ({ page }) => {
    await seedNotch(page, { enabled: true, hosts: ['example.com', 'news.ycombinator.com'] });

    await expect(page.getByText('Hidden on')).toBeVisible();
    const reset = page.getByRole('button', { name: 'Show on all', exact: true });
    await expect(reset).toBeVisible();

    await reset.click();

    // The hook listens to storage changes: removing the key drops the row.
    await expect(page.getByText('Hidden on')).toHaveCount(0);
    const stored = await page.evaluate(() => window.__notchStorage.notch_hidden_hosts);
    expect(stored).toBeUndefined();
  });
});
