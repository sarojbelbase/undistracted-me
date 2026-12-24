/**
 * Settings "AI access" tab (local MCP bridge, Beta).
 *
 * Covers:
 *  - The tab is present and opens (AI access header + Beta badge + master switch)
 *  - Enable toggle persists um_mcp.enabled in chrome.storage.local
 *  - Disable toggle persists um_mcp.enabled === false
 *  - Pairing persists um_mcp.token and collapses step 1 to a masked Paired state
 *  - Access + a group toggle persist the right allowWrites/groups flags
 *  - An empty pairing code does not write a token
 *
 * Playwright runs against the Vite dev server, so the MV3 `chrome` object is
 * absent. We inject a minimal in-memory chrome.storage.local mock (get/set/
 * onChanged + chrome.permissions.request) via addInitScript, BEFORE the page
 * loads, so useMcpConfig's hasStorage() gate passes. No real network or socket
 * is involved: the loopback permission request resolves immediately and the
 * service worker never runs.
 *
 * The access controls are inert until the tab is switched on, so each test
 * enables it first. Settings shows the tab as "AI access"; the panel itself is
 * titled "AI access".
 */

import { test, expect } from '@playwright/test';

// The first test after a cold Vite start pays the whole transform cost; the
// default 20s budget leaves no room for the Settings shell to appear. Later
// tests in this file are fast.
test.describe.configure({ timeout: 45000 });

test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  // Match the shared Settings seed: hide widgets, English, dark mode, Quick Tour dismissed
  await page.addInitScript(() => {
    localStorage.setItem('showWidgets', 'false');
    localStorage.setItem('language', 'en');
    localStorage.setItem('app_mode', 'dark');
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { quickTourSeenVersion: '5.0.0' } }));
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
      // The tab is only a note on the website.
      runtime: { id: 'test', onMessage: { addListener() {}, removeListener() {} }, sendMessage: async () => undefined },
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

  // domcontentloaded, not networkidle: background telemetry requests can keep
  // the network busy indefinitely, and the Settings button is the real
  // readiness signal here. Allow for a cold Vite start on the first test.
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Settings', exact: true }).waitFor({ state: 'visible', timeout: 20000 });
});

/** Open the Settings panel and switch to the "AI access" tab. */
async function openAiConnections(page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'AI access' }).click();
}

/** Open the tab and switch AI access on, waiting for the setup flow. */
async function enableAiConnections(page) {
  await openAiConnections(page);
  await page.getByRole('switch', { name: 'AI access' }).click();
  await page.waitForFunction(() => window.__mcpStorage?.['um_mcp']?.enabled === true, null, { timeout: 5000 });
  await page.getByRole('button', { name: 'Set up', exact: true }).waitFor({ state: 'visible', timeout: 5000 });
}

test('AI access tab is present and opens', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'AI access' })).toBeVisible();
  await page.getByRole('tab', { name: 'AI access' }).click();

  await expect(page.getByRole('tabpanel', { name: 'AI access' })).toBeVisible();
  await expect(page.getByText('Beta', { exact: true })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'AI access' })).toBeVisible();
  // Turned off: the honest empty state, not a fake "Connected".
  await expect(page.getByText('No AI app can reach this browser')).toBeVisible();
});

test('enabling persists um_mcp.enabled === true', async ({ page }) => {
  await openAiConnections(page);

  const enable = page.getByRole('switch', { name: 'AI access' });
  await expect(enable).toHaveAttribute('aria-checked', 'false');
  await enable.click();

  await page.waitForFunction(() => window.__mcpStorage?.['um_mcp']?.enabled === true, null, { timeout: 5000 });
  const enabled = await page.evaluate(() => window.__mcpStorage['um_mcp'].enabled);
  expect(enabled).toBe(true);
  await expect(enable).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: 'Set up', exact: true })).toBeVisible();
});

test('disabling persists um_mcp.enabled === false', async ({ page }) => {
  await openAiConnections(page);

  const enable = page.getByRole('switch', { name: 'AI access' });
  await enable.click();
  await page.waitForFunction(() => window.__mcpStorage?.['um_mcp']?.enabled === true, null, { timeout: 5000 });

  await enable.click();
  await page.waitForFunction(() => window.__mcpStorage?.['um_mcp']?.enabled === false, null, { timeout: 5000 });

  const enabled = await page.evaluate(() => window.__mcpStorage['um_mcp'].enabled);
  expect(enabled).toBe(false);
  await expect(enable).toHaveAttribute('aria-checked', 'false');
});

test('pairing a code persists it and shows the paired state', async ({ page }) => {
  await enableAiConnections(page);

  await page.getByRole('button', { name: 'Set up', exact: true }).click();
  await page.getByLabel('Pairing code').fill('secret-token-123');
  await page.getByRole('button', { name: 'Pair', exact: true }).click();

  await page.waitForFunction(() => window.__mcpStorage?.['um_mcp']?.token === 'secret-token-123', null, { timeout: 5000 });
  const token = await page.evaluate(() => window.__mcpStorage['um_mcp'].token);
  expect(token).toBe('secret-token-123');

  // The step says so, the code is gone and the way to the next step is open.
  await expect(page.getByRole('status').filter({ hasText: 'Paired' })).toBeVisible();
  await expect(page.getByLabel('Pairing code')).toHaveCount(0);
  await expect(page.getByText('secret-token-123')).toHaveCount(0);
  await page.getByRole('button', { name: 'Next: Your AI app' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('This browser is paired', { exact: true })).toBeVisible();
});

test('access level and a tool group persist the right flags', async ({ page }) => {
  await enableAiConnections(page);

  await page.getByRole('radio', { name: 'Make changes' }).click();
  await page.getByRole('switch', { name: 'Blocked sites' }).click();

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

test('an empty pairing code does not write a token', async ({ page }) => {
  await enableAiConnections(page);

  await page.getByRole('button', { name: 'Set up', exact: true }).click();
  const input = page.getByLabel('Pairing code');
  await input.fill('   '); // whitespace only: draft.trim() is empty

  await expect(page.getByRole('button', { name: 'Pair', exact: true })).toBeDisabled();

  const token = await page.evaluate(() => window.__mcpStorage?.['um_mcp']?.token ?? '');
  expect(token).toBe('');

  // Still unpaired: the input stays and there is no way on.
  await expect(input).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next: Your AI app' })).toBeDisabled();
});
