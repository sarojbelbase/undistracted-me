/**
 * Profile Studio → Routines end-to-end tests.
 *
 * Covers:
 *  1. Creating a routine with a `notify` action through the UI, saving it, and
 *     running it (the run falls back to a snackbar in the plain browser harness,
 *     where chrome.notifications is unavailable).
 *  2. Running a routine whose `embedUrl` action is set to `javascript:alert(1)`
 *     shows "Error: Unsafe URL" in the result modal with no iframe rendered.
 *
 * Note: the embedUrl routine is seeded through the profiles store because the
 * manual "Run" path is the only one that exercises the sanitizer end to end
 * without network. The action-type `Select` is covered separately by the
 * "changing an action type via the Select does not close the editor" test.
 *
 * Out of scope (by design): scheduled / location / battery / app triggers all
 * need the extension runtime or device APIs.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Base localStorage seeds for a clean canvas. A single Clock widget instance is
 * seeded so the default widget grid (which fires weather/stock/RSS network
 * requests) is never mounted, keeping `networkidle` fast and deterministic.
 */
function baseStorage(extra = {}) {
  return {
    app_mode: 'dark',
    language: 'en',
    // Suppress the quick tour and the one-time "What's new" toast.
    undistracted_settings: {
      state: { quickTourSeenVersion: '4.0.0', whatsNewSeenVersion: '5.0.0' },
      version: 0,
    },
    widget_instances: {
      state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: {} },
      version: 0,
    },
    ...extra,
  };
}

/** A valid profile def with one pre-seeded routine. */
function profilesWith(routines) {
  return {
    undistracted_profiles: {
      state: {
        profiles: [
          {
            id: 'default',
            name: 'Default',
            isDefault: true,
            routines,
          },
        ],
        activeId: 'default',
      },
      version: 1,
    },
  };
}

async function loadWith(page, storage = {}) {
  await page.addInitScript((entries) => {
    for (const [k, v] of Object.entries(entries)) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }, storage);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Settings', exact: true }).waitFor({ state: 'visible', timeout: 5000 });
}

/**
 * Open the Routines section: Settings → Profiles → edit the Default profile →
 * Routines. Returns the profile studio dialog locator.
 */
async function openRoutinesSection(page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Profiles' }).click();
  await page.getByRole('button', { name: 'Edit Default' }).click();
  await page.getByRole('tab', { name: 'Routines' }).click();
}

/** Open the routine editor (Routines section + "New Routine"). */
async function openRoutineEditor(page) {
  await openRoutinesSection(page);
  await page.getByRole('button', { name: 'New Routine' }).click();
  const editor = page.getByRole('dialog', { name: 'New routine' });
  await expect(editor).toBeVisible();
  return editor;
}

// ─────────────────────────────────────────────────────────────────────────────

test.describe('Profile Studio: Routines', () => {
  test('create a routine with a notify action, save it and run it', async ({ page }) => {
    await loadWith(page, baseStorage());

    const editor = await openRoutineEditor(page);
    await editor.getByLabel('Routine name').fill('Morning Routine');
    await editor.getByRole('button', { name: 'Add action' }).click();
    await editor.getByLabel('Notification title').fill('Good morning');
    await editor.getByRole('button', { name: 'Save' }).click();

    // The saved routine appears in the list (on the Studio draft).
    await expect(page.getByText('Morning Routine')).toBeVisible();

    // Run it: the notify action falls back to a snackbar without chrome.notifications.
    await page.getByRole('button', { name: 'Run Morning Routine' }).click();
    await expect(page.getByText('Ran Morning Routine.')).toBeVisible();
  });

  test('changing an action type via the Select does not close the editor', async ({ page }) => {
    await loadWith(page, baseStorage());

    const editor = await openRoutineEditor(page);
    await editor.getByLabel('Routine name').fill('Select Test');
    await editor.getByRole('button', { name: 'Add action' }).click();

    // Open the action-type Select (portaled outside the dialog) and pick a
    // different action type. This must not trip the Settings outside-click
    // handler and tear down the whole editor stack.
    await editor.getByRole('button', { name: 'Action', exact: true }).click();
    await page.getByRole('option', { name: 'Change theme' }).click();

    await expect(editor).toBeVisible();
    // The setTheme action reveals its Accent/Mode/Card-style selectors.
    await expect(page.getByLabel('Accent')).toBeVisible();
  });

  test('embedUrl action with a javascript: URL shows Unsafe URL and no iframe', async ({ page }) => {
    await loadWith(page, baseStorage(profilesWith([
      {
        id: 'rout_embed',
        name: 'Unsafe Embed',
        enabled: true,
        trigger: { type: 'manual' },
        actions: [{ type: 'embedUrl', params: { url: 'javascript:alert(1)' } }],
      },
    ])));

    await openRoutinesSection(page);

    // The seeded routine is listed in the Routines section.
    await expect(page.getByText('Unsafe Embed')).toBeVisible();

    // Run it: the embedUrl action fails sanitization, so the result modal shows
    // "Error: Unsafe URL" and renders no iframe.
    await page.getByRole('button', { name: 'Run Unsafe Embed' }).click();

    const result = page.getByRole('dialog', { name: 'Routine result' });
    await expect(result).toBeVisible();
    await expect(result.getByText('Error: Unsafe URL')).toBeVisible();
    await expect(page.locator('iframe')).toHaveCount(0);
  });
});
