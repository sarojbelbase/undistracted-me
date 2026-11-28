/**
 * Settings "AI connections" tab (local MCP bridge, Beta).
 *
 * Covers:
 *  - The tab is present and opens (Beta banner + Enable toggle)
 *  - Enable toggle persists um_mcp.enabled in chrome.storage.local
 *  - Disable toggle persists um_mcp.enabled === false
 *  - Saving a pairing token persists um_mcp.token and shows a masked Paired state
 *  - Allow-writes + a tool-group toggle persist the right allowWrites/groups flags
 *  - An empty-token Save does not write a token
 *
 * Playwright runs against the Vite dev server, so the MV3 `chrome` object is
 * absent. We inject a minimal in-memory chrome.storage.local mock (get/set/
 * onChanged + chrome.permissions.request) via addInitScript, BEFORE the page
 * loads, so useMcpConfig's hasStorage() gate passes. No real network or socket
 * is involved: the loopback permission request resolves immediately and the
 * service worker never runs.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  // Match the shared Settings seed: hide widgets, English, dark mode, Quick Tour dismissed
  await page.addInitScript(() => {
    localStorage.setItem('showWidgets', 'false');
    localStorage.setItem('language', 'en');
    localStorage.setItem('app_mode', 'dark');
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { quickTourSeenVersion: '4.0.0' } }));
  });

  // Minimal in-memory chrome.storage.local + chrome.permissions mock. The backing
  // store and listeners are exposed on window so tests can assert persisted state.
  await page.addInitScript(() => {
    window.__mcpStorage = {};
    window.__mcpListeners = [];

    const fire = (changes) => {
      for (const fn of window.__mcpListeners) {
        try {
          fn(changes, 'local');
        } catch {
          /* ignore listener errors */
        }
      }
    };

    window.chrome = {
      storage: {
        local: {
          get: (key) => {
            if (Array.isArray(key)) {
              const out = {};
              for (const k of key) out[k] = window.__mcpStorage[k];
              return Promise.resolve(out);
            }
            if (key && typeof key === 'object') {
              const out = {};
              for (const k of Object.keys(key)) out[k] = window.__mcpStorage[k] ?? key[k];
              return Promise.resolve(out);
            }
            if (typeof key === 'string') {
              return Promise.resolve({ [key]: window.__mcpStorage[key] });
            }
            return Promise.resolve({ ...window.__mcpStorage });
          },
          set: (obj) => {
            const changes = {};
            for (const [k, v] of Object.entries(obj)) {
              const oldValue = window.__mcpStorage[k];
              window.__mcpStorage[k] = v;
              changes[k] = { oldValue, newValue: v };
            }
            fire(changes);
            return Promise.resolve();
          },
          remove: (key) => {
            const keys = Array.isArray(key) ? key : [key];
            for (const k of keys) delete window.__mcpStorage[k];
            return Promise.resolve();
          },
          clear: () => {
            for (const k of Object.keys(window.__mcpStorage)) delete window.__mcpStorage[k];
            return Promise.resolve();
          },
        },
        onChanged: {
          addListener: (fn) => {
            window.__mcpListeners.push(fn);
          },
          removeListener: (fn) => {
            window.__mcpListeners = window.__mcpListeners.filter((f) => f !== fn);
          },
        },
      },
      permissions: {
        request: () => Promise.resolve(true),
      },
    };
  });

  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Settings', exact: true }).waitFor({ state: 'visible', timeout: 5000 });
});

/** Open the Settings panel and switch to the "AI connections" tab. */
async function openAiConnections(page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'AI connections' }).click();
}

test('AI connections tab is present and opens', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'AI connections' })).toBeVisible();
  await page.getByRole('tab', { name: 'AI connections' }).click();

  await expect(page.getByText('Beta: connect local AI apps like Claude and Cursor to control this extension.')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'AI connections' })).toBeVisible();
});

test('enabling persists um_mcp.enabled === true', async ({ page }) => {
  await openAiConnections(page);

  const enable = page.getByRole('switch', { name: 'AI connections' });
  await expect(enable).toHaveAttribute('aria-checked', 'false');
  await enable.click();

  await page.waitForFunction(() => window.__mcpStorage?.['um_mcp']?.enabled === true, null, { timeout: 5000 });
  const enabled = await page.evaluate(() => window.__mcpStorage['um_mcp'].enabled);
  expect(enabled).toBe(true);
  await expect(enable).toHaveAttribute('aria-checked', 'true');
});

test('disabling persists um_mcp.enabled === false', async ({ page }) => {
  await openAiConnections(page);

  const enable = page.getByRole('switch', { name: 'AI connections' });
  await enable.click();
  await page.waitForFunction(() => window.__mcpStorage?.['um_mcp']?.enabled === true, null, { timeout: 5000 });

  await enable.click();
  await page.waitForFunction(() => window.__mcpStorage?.['um_mcp']?.enabled === false, null, { timeout: 5000 });

  const enabled = await page.evaluate(() => window.__mcpStorage['um_mcp'].enabled);
  expect(enabled).toBe(false);
  await expect(enable).toHaveAttribute('aria-checked', 'false');
});

test('saving a pairing token persists it and shows a masked Paired state', async ({ page }) => {
  await openAiConnections(page);

  await page.getByLabel('Pairing token').fill('secret-token-123');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await page.waitForFunction(() => window.__mcpStorage?.['um_mcp']?.token === 'secret-token-123', null, { timeout: 5000 });
  const token = await page.evaluate(() => window.__mcpStorage['um_mcp'].token);
  expect(token).toBe('secret-token-123');

  // The input collapses to the masked "Paired" pill and is no longer shown
  await expect(page.getByText(/Paired/)).toBeVisible();
  await expect(page.getByLabel('Pairing token')).toBeHidden();
});

test('allow-writes and a tool group persist the right flags', async ({ page }) => {
  await openAiConnections(page);

  await page.getByRole('switch', { name: 'Allow AI to make changes' }).click();
  await page.getByRole('switch', { name: 'Blocking tools' }).click();

  await page.waitForFunction(
    () => window.__mcpStorage?.['um_mcp']?.allowWrites === true && window.__mcpStorage?.['um_mcp']?.groups?.blocking === true,
    null,
    { timeout: 5000 },
  );

  const stored = await page.evaluate(() => window.__mcpStorage['um_mcp']);
  expect(stored.allowWrites).toBe(true);
  expect(stored.groups.blocking).toBe(true);
  expect(stored.groups.pocket).toBe(false);
  expect(stored.groups.events).toBe(false);
  expect(stored.groups.profiles).toBe(false);
});

test('an empty-token Save does not write a token', async ({ page }) => {
  await openAiConnections(page);

  const input = page.getByLabel('Pairing token');
  await input.fill('   '); // whitespace only: tokenDraft.trim() is empty

  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

  const token = await page.evaluate(() => window.__mcpStorage?.['um_mcp']?.token ?? '');
  expect(token).toBe('');

  // Still unpaired: the input remains visible and no masked Paired state appears
  await expect(input).toBeVisible();
  await expect(page.getByText(/Paired/)).toHaveCount(0);
});
