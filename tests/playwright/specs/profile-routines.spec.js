/**
 * Settings → Routines end-to-end tests.
 *
 * Covers the 5.1.0 R-05 editor:
 *  1. Creating a routine with a notify action (chosen from the grouped
 *     "Add action" menu), saving it, reopening it by clicking the row, and
 *     running it (the run falls back to a snackbar in the plain browser
 *     harness, where chrome.notifications is unavailable).
 *  2. The six trigger tiles switch the trigger type and reveal that type's
 *     fields.
 *  3. The add-action menu adds the chosen action type (never a silent notify)
 *     and the up/down controls reorder the list.
 *  4. A template prefills a draft that does NOT persist until Save.
 *  5. A routine whose `embedUrl` action is `javascript:alert(1)` shows
 *     "Error: Unsafe URL" in the result modal with no iframe rendered.
 *
 * Note: the embedUrl routine is seeded through the profiles store because the
 * manual "Run" path is the only one that exercises the sanitizer end to end
 * without network.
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
      state: { quickTourSeenVersion: '5.0.0', whatsNewSeenVersion: '5.0.0' },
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
 * Open the Routines tab: Settings → Routines. Returns nothing; the tab reads the
 * seeded active `default` profile's routines.
 */
async function openRoutinesSection(page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Routines' }).click();
}

/** Open the routine editor (Routines section + "New routine"). */
async function openRoutineEditor(page) {
  await openRoutinesSection(page);
  await page.getByRole('button', { name: 'New routine' }).click();
  const editor = page.getByRole('dialog', { name: 'New routine' });
  await expect(editor).toBeVisible();
  return editor;
}

/** Pick an action type from the grouped "Add action" menu. */
async function addAction(page, editor, menuItemName) {
  await editor.getByRole('button', { name: 'Add action' }).click();
  // ActionMenu portals to document.body, so scope the item to the page.
  await page.getByRole('menuitem', { name: menuItemName }).click();
}

/** The action labels in list order (top to bottom). */
async function actionOrder(editor) {
  const rows = await editor
    .getByRole('button', { name: /^(Send a notification|Change theme|Activate a profile)/ })
    .all();
  return Promise.all(rows.map((row) => row.locator('.rt-action__label').innerText()));
}

/** Read the seeded default profile's routines straight from localStorage. */
async function storedRoutines(page) {
  const raw = await page.evaluate(() => localStorage.getItem('undistracted_profiles'));
  return raw ? JSON.parse(raw)?.state?.profiles?.[0]?.routines ?? [] : [];
}

// ─────────────────────────────────────────────────────────────────────────────

test.describe('Settings: Routines', () => {
  test('create a routine with a notify action, save it, reopen it and run it', async ({ page }) => {
    await loadWith(page, baseStorage());

    const editor = await openRoutineEditor(page);
    await editor.getByLabel('Routine name').fill('Morning Routine');
    await addAction(page, editor, 'Send a notification');
    // A newly added action opens its parameter editor.
    await editor.getByLabel('Notification title').fill('Good morning');
    await editor.getByRole('button', { name: 'Save' }).click();

    // The saved routine appears in the list.
    const row = page.getByRole('listitem').filter({ hasText: 'Morning Routine' });
    await expect(row).toBeVisible();

    // Clicking the row body reopens the editor on that routine.
    await row.getByRole('button', { name: /^Morning Routine\./ }).click();
    const reopened = page.getByRole('dialog', { name: 'Edit routine: Morning Routine' });
    await expect(reopened).toBeVisible();
    await expect(reopened.getByLabel('Routine name')).toHaveValue('Morning Routine');
    await reopened.getByRole('button', { name: 'Cancel' }).click();

    // Run it: the notify action falls back to a snackbar without chrome.notifications.
    await page.getByRole('button', { name: 'Run Morning Routine' }).click();
    await expect(page.getByText('Ran Morning Routine.')).toBeVisible();
  });

  test('the six trigger tiles switch type and reveal that type fields', async ({ page }) => {
    await loadWith(page, baseStorage());

    const editor = await openRoutineEditor(page);

    // Manual is the default.
    await expect(editor.getByRole('button', { name: /^Manual/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(editor.getByLabel('Routine time')).toHaveCount(0);

    // Schedule reveals weekday chips + a time input.
    await editor.getByRole('button', { name: /^Schedule/ }).click();
    await expect(editor.getByRole('button', { name: /^Schedule/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(editor.getByRole('button', { name: /^Manual/ })).toHaveAttribute('aria-pressed', 'false');
    await expect(editor.getByLabel('Routine time')).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Mon', exact: true })).toBeVisible();

    // Battery reveals the threshold field and the charging toggle.
    await editor.getByRole('button', { name: /^Battery/ }).click();
    await expect(editor.getByLabel('Battery level threshold')).toBeVisible();
    await expect(editor.getByRole('switch', { name: 'Only while not charging' })).toBeVisible();
    await expect(editor.getByLabel('Routine time')).toHaveCount(0);

    // Website (type "app") reveals the host field.
    await editor.getByRole('button', { name: /^Website/ }).click();
    await expect(editor.getByLabel('Website')).toBeVisible();

    // Back to Manual clears the type-specific fields.
    await editor.getByRole('button', { name: /^Manual/ }).click();
    await expect(editor.getByLabel('Website')).toHaveCount(0);
  });

  test('the add-action menu adds the chosen type and up/down reorders it', async ({ page }) => {
    await loadWith(page, baseStorage());

    const editor = await openRoutineEditor(page);
    await editor.getByLabel('Routine name').fill('Order Test');

    await addAction(page, editor, 'Send a notification');
    await addAction(page, editor, 'Change theme');

    // The second action really is setTheme: its params (Accent/Mode) are shown.
    await expect(editor.getByLabel('Accent')).toBeVisible();
    expect(await actionOrder(editor)).toEqual(['Send a notification', 'Change theme']);

    // The first row's "up" is disabled; the second row's "up" moves it above.
    await expect(editor.getByRole('button', { name: 'Move action up' }).first()).toBeDisabled();
    await editor.getByRole('button', { name: 'Move action up' }).nth(1).click();
    expect(await actionOrder(editor)).toEqual(['Change theme', 'Send a notification']);

    // Moving the first row down puts the notify action back on top.
    await editor.getByRole('button', { name: 'Move action down' }).first().click();
    expect(await actionOrder(editor)).toEqual(['Send a notification', 'Change theme']);
  });

  test('a template prefills a draft that does not save until Save', async ({ page }) => {
    await loadWith(page, baseStorage(profilesWith([])));

    await openRoutinesSection(page);
    await expect(page.getByText('Start from a template')).toBeVisible();

    // Open the template: it prefills the editor but the list is still empty.
    await page.getByRole('button', { name: /Start the workday/ }).click();
    const editor = page.getByRole('dialog', { name: 'Edit routine: Start the workday' });
    await expect(editor).toBeVisible();
    await expect(editor.getByLabel('Routine name')).toHaveValue('Start the workday');
    await expect(editor.getByRole('button', { name: /^Schedule/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(editor.getByLabel('Routine time')).toHaveValue('09:00');

    // Cancel discards the draft: nothing was written.
    await editor.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Start from a template')).toBeVisible();
    expect(await storedRoutines(page)).toHaveLength(0);

    // Open it again and Save: now it persists.
    await page.getByRole('button', { name: /Start the workday/ }).click();
    await page.getByRole('dialog', { name: 'Edit routine: Start the workday' })
      .getByRole('button', { name: 'Save' })
      .click();

    const saved = page.getByRole('listitem').filter({ hasText: 'Start the workday' });
    await expect(saved).toBeVisible();
    const routines = await storedRoutines(page);
    expect(routines).toHaveLength(1);
    expect(routines[0].name).toBe('Start the workday');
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
