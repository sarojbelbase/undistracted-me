/**
 * Settings → Routines → Flows end-to-end tests (5.4.0).
 *
 * The Playwright harness loads the web build, where chrome.storage and the
 * service worker are absent, so recording cannot actually start. These tests
 * cover the parts that must work in any host: the segment switch, the honest
 * empty state, the record dialog's validation and extension-required error,
 * and the routine editor's "Run a flow" action wiring.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

function baseStorage(extra = {}) {
  return {
    app_mode: 'dark',
    language: 'en',
    undistracted_settings: {
      state: { quickTourSeenVersion: '5.0.0', whatsNewSeenVersion: '5.4.0' },
      version: 0,
    },
    widget_instances: {
      state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: {} },
      version: 0,
    },
    ...extra,
  };
}

async function loadWith(page, storage = {}) {
  await page.addInitScript((entries) => {
    for (const [k, v] of Object.entries(entries)) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }, storage);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page
    .getByRole('button', { name: 'Settings', exact: true })
    .waitFor({ state: 'visible', timeout: 5000 });
}

async function openFlowsTab(page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Routines' }).click();
  await page.getByRole('radio', { name: 'Flows' }).click();
}

async function openRoutineEditor(page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Routines' }).click();
  await page.getByRole('button', { name: 'New routine' }).click();
  const editor = page.getByRole('dialog', { name: 'New routine' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('Settings: Flows', () => {
  test('switches between Routines and Flows and shows the empty state', async ({ page }) => {
    await loadWith(page, baseStorage());

    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('tab', { name: 'Routines' }).click();

    const routinesSegment = page.getByRole('radio', { name: 'Routines' });
    const flowsSegment = page.getByRole('radio', { name: 'Flows' });
    await expect(routinesSegment).toHaveAttribute('aria-checked', 'true');

    await flowsSegment.click();
    await expect(flowsSegment).toHaveAttribute('aria-checked', 'true');
    await expect(routinesSegment).toHaveAttribute('aria-checked', 'false');

    await expect(page.getByText('No flows yet')).toBeVisible();
    await expect(
      page.getByText('Record steps you repeat, like opening a report or filling a form.'),
    ).toBeVisible();
    await expect(
      page.getByText('Saved on this device and encrypted. Not synced. Passwords are never saved.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Record a flow' }).first()).toBeVisible();

    // The segment is the source of truth: going back restores the routine list.
    await routinesSegment.click();
    await expect(page.getByRole('button', { name: 'New routine' })).toBeVisible();
    await expect(page.getByText('No flows yet')).toHaveCount(0);
  });

  test('record dialog validates the URL and explains the extension requirement', async ({ page }) => {
    await loadWith(page, baseStorage());
    await openFlowsTab(page);

    await page.getByRole('button', { name: 'Record a flow' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Record a flow' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Flow name')).toBeVisible();
    await expect(dialog.getByLabel('Start at')).toBeVisible();

    const start = dialog.getByRole('button', { name: 'Start recording' });
    await expect(start).toBeDisabled();

    // A non-http scheme is rejected by the shared sanitizer.
    await dialog.getByLabel('Start at').fill('javascript:alert(1)');
    await dialog.getByLabel('Start at').blur();
    await expect(dialog.getByRole('alert')).toHaveText(
      'Enter a full address, like https://example.com',
    );
    await expect(start).toBeDisabled();

    // In the web harness there is no worker: say so instead of pretending.
    await dialog.getByLabel('Start at').fill('https://example.com');
    await expect(start).toBeEnabled();
    await start.click();
    await expect(dialog.getByRole('alert')).toHaveText('Recording needs the browser extension.');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('a routine can add Run a flow and persists the action', async ({ page }) => {
    await loadWith(page, baseStorage());
    const editor = await openRoutineEditor(page);

    await editor.getByRole('button', { name: 'Add action' }).click();
    await page.getByRole('menuitem', { name: 'Run a flow' }).click();

    // The action summary and its parameter editor appear.
    await expect(editor.getByText('Run a flow').first()).toBeVisible();
    await expect(editor.getByText('No flows yet.')).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Record one' })).toBeVisible();

    await editor.getByLabel('Routine name').fill('Open the report');
    await editor.getByRole('button', { name: 'Save' }).click();
    await expect(editor).toHaveCount(0);

    const stored = await page.evaluate(() => {
      const raw = localStorage.getItem('undistracted_profiles');
      return JSON.parse(raw)?.state?.profiles?.[0]?.routines ?? [];
    });
    const routine = stored.find((item) => item.name === 'Open the report');
    expect(routine).toBeTruthy();
    expect(routine.actions).toEqual([
      expect.objectContaining({ type: 'runFlow', params: { flowId: '' } }),
    ]);
  });
});

test.describe('Flow review deep link', () => {
  test('?open=flows opens Settings at Routines and strips the param', async ({ page }) => {
    await loadWith(page, baseStorage());
    // Navigate to the real new-tab entry directly: the dev root redirect (/ →
    // /entries/index.html) drops query strings, so use the entry path.
    await page.goto('/entries/index.html?open=flows', { waitUntil: 'networkidle' });

    // The review action lands on the Routines tab of Settings.
    await expect(page.getByRole('dialog', { name: 'Canvas settings' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Routines' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // The param is consumed and removed so a refresh does not re-open the panel.
    const stillHasOpen = await page.evaluate(
      () => new URLSearchParams(location.search).has('open'),
    );
    expect(stillHasOpen).toBe(false);
  });

  test('a plain load without the param leaves Settings closed', async ({ page }) => {
    await loadWith(page, baseStorage());

    await expect(page.getByRole('dialog', { name: 'Canvas settings' })).toHaveCount(0);
    const stillHasOpen = await page.evaluate(
      () => new URLSearchParams(location.search).has('open'),
    );
    expect(stillHasOpen).toBe(false);
  });
});
