/**
 * Settings → Routines end-to-end tests.
 *
 * Covers the routine editor:
 *  1. Creating a routine with a notify action (picked from the action tiles),
 *     saving it, reopening it by clicking the row and running it (the run falls
 *     back to a snackbar in the plain browser harness, where
 *     chrome.notifications is unavailable).
 *  2. The six trigger tiles switch the trigger type, with the mouse and the
 *     arrow keys, and reveal that type's fields.
 *  3. The action tiles add the chosen action type (never a silent notify) and
 *     the drag handle reorders the list from the keyboard.
 *  4. A template prefills a draft that does NOT persist until Save.
 *  5. A routine whose `embedUrl` action is `javascript:alert(1)` shows
 *     "This link can't be opened here" in the result dialog with no iframe
 *     rendered.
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

/**
 * Pick an action tile, which shows that action's fields. A new routine shows the
 * tiles right away; once it has an action they wait behind "Add action".
 */
async function pickAction(editor, name) {
  const more = editor.getByRole('button', { name: 'Add action', exact: true });
  if (await more.count()) await more.click();
  await editor.getByRole('radio', { name, exact: true }).click();
}

/** Put the picked action in the list. */
async function confirmAction(editor) {
  await editor.getByRole('button', { name: 'Add', exact: true }).click();
}

/** The action labels in list order (top to bottom). */
const actionOrder = (editor) => editor.locator('.auto-item .w-row-title');

/** Focus the handle of an action, grab it, press the keys and drop it. */
async function moveAction(page, editor, name, keys) {
  await editor.getByRole('button', { name: new RegExp(`^Reorder ${name}\\.`) }).focus();
  for (const key of ['Space', ...keys, 'Space']) await page.keyboard.press(key);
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
    await pickAction(editor, 'Send a notification');
    // The picked action shows its fields before it is added.
    await editor.getByLabel('Notification title').fill('Good morning');
    await confirmAction(editor);
    await expect(actionOrder(editor)).toHaveText(['Send a notification']);
    await editor.getByRole('button', { name: 'Save' }).click();

    // The saved routine appears in the list.
    const row = page.getByRole('listitem').filter({ hasText: 'Morning Routine' });
    await expect(row).toBeVisible();
    const [stored] = await storedRoutines(page);
    expect(stored.actions).toEqual([
      { type: 'notify', params: { title: 'Good morning', body: '' } },
    ]);

    // The name is a button. Clicking the line under it reopens the editor too.
    await expect(row.getByRole('button', { name: /^Morning Routine\./ })).toBeVisible();
    const line = await row.locator('.settings-row__desc').boundingBox();
    await page.mouse.click(line.x + line.width - 6, line.y + line.height / 2);
    const reopened = page.getByRole('dialog', { name: 'Edit routine: Morning Routine' });
    await expect(reopened).toBeVisible();
    await expect(reopened.getByLabel('Routine name')).toHaveValue('Morning Routine');
    await reopened.getByRole('button', { name: 'Cancel' }).click();

    // Run it: the notify action falls back to a snackbar without chrome.notifications.
    await page.getByRole('button', { name: 'Run Morning Routine' }).click();
    await expect(page.getByText('Ran Morning Routine')).toBeVisible();
  });

  test('the six trigger tiles switch type and reveal that type fields', async ({ page }) => {
    await loadWith(page, baseStorage());

    const editor = await openRoutineEditor(page);
    const tiles = editor.getByRole('radiogroup', { name: 'When it runs' });
    const tile = (name) => tiles.getByRole('radio', { name });
    await expect(tiles.getByRole('radio')).toHaveCount(6);

    // Manual is the default.
    await expect(tile(/^Manual/)).toHaveAttribute('aria-checked', 'true');
    await expect(editor.getByLabel('Routine time')).toHaveCount(0);

    // Schedule reveals the days and the time. A picked day reads as pressed.
    await tile(/^Schedule/).click();
    await expect(tile(/^Schedule/)).toHaveAttribute('aria-checked', 'true');
    await expect(tile(/^Manual/)).toHaveAttribute('aria-checked', 'false');
    await expect(editor.getByLabel('Routine time')).toBeVisible();
    const day = (name) => editor.getByRole('button', { name, exact: true });
    await expect(day('Monday')).toHaveAttribute('aria-pressed', 'true');
    await expect(day('Sunday')).toHaveAttribute('aria-pressed', 'false');
    await day('Monday').click();
    await expect(day('Monday')).toHaveAttribute('aria-pressed', 'false');

    // The arrow keys move the choice, like any radio group.
    await tile(/^Schedule/).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tile(/^Profile/)).toHaveAttribute('aria-checked', 'true');
    await expect(editor.getByLabel('Routine time')).toHaveCount(0);

    // Battery reveals the threshold field and the charging toggle.
    await tile(/^Battery/).click();
    await expect(editor.getByLabel('Battery level')).toBeVisible();
    await expect(editor.getByRole('switch', { name: 'Only while not charging' })).toBeVisible();
    await expect(editor.getByLabel('Routine time')).toHaveCount(0);

    // Website (type "app") reveals the host field.
    await tile(/^Website/).click();
    await expect(editor.getByLabel('Website')).toBeVisible();

    // Back to Manual clears the type-specific fields.
    await tile(/^Manual/).click();
    await expect(editor.getByLabel('Website')).toHaveCount(0);
  });

  test('the action tiles add the chosen type and the handle reorders it', async ({ page }) => {
    await loadWith(page, baseStorage());

    const editor = await openRoutineEditor(page);
    await editor.getByLabel('Routine name').fill('Order Test');

    await pickAction(editor, 'Send a notification');
    await confirmAction(editor);
    await pickAction(editor, 'Change theme');
    // The second action really is setTheme: its params (Accent/Mode) are shown.
    await expect(editor.getByLabel('Accent')).toBeVisible();
    await confirmAction(editor);
    await expect(actionOrder(editor)).toHaveText(['Send a notification', 'Change theme']);

    // The first action has nowhere to go up; the second one moves above it.
    await moveAction(page, editor, 'Send a notification', ['ArrowUp']);
    await expect(actionOrder(editor)).toHaveText(['Send a notification', 'Change theme']);
    await moveAction(page, editor, 'Change theme', ['ArrowUp']);
    await expect(actionOrder(editor)).toHaveText(['Change theme', 'Send a notification']);

    // Moving the first one down puts the notify action back on top.
    await moveAction(page, editor, 'Change theme', ['ArrowDown']);
    await expect(actionOrder(editor)).toHaveText(['Send a notification', 'Change theme']);

    // The order on screen is the order that is saved.
    await editor.getByRole('button', { name: 'Save' }).click();
    await expect(editor).toHaveCount(0);
    const [stored] = await storedRoutines(page);
    expect(stored.actions.map((a) => a.type)).toEqual(['notify', 'setTheme']);
  });

  test('a template prefills a draft that does not save until Save', async ({ page }) => {
    await loadWith(page, baseStorage(profilesWith([])));

    await openRoutinesSection(page);
    await expect(page.getByText('Start from a template')).toBeVisible();

    // Open the template: it prefills the editor but the list is still empty.
    await page.getByRole('button', { name: /Start the workday/ }).click();
    // Nothing is stored yet, so it opens as a new routine.
    const editor = page.getByRole('dialog', { name: 'New routine' });
    await expect(editor).toBeVisible();
    await expect(editor.getByLabel('Routine name')).toHaveValue('Start the workday');
    await expect(editor.getByRole('radio', { name: /^Schedule/ })).toHaveAttribute('aria-checked', 'true');
    await expect(
      editor.getByRole('group', { name: 'Routine time' }).getByRole('button'),
    ).toHaveText(['09', '00']); // the clock is 24-hour until the person picks 12-hour

    // Cancel discards the draft: nothing was written.
    await editor.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Start from a template')).toBeVisible();
    expect(await storedRoutines(page)).toHaveLength(0);

    // Open it again and Save: now it persists.
    await page.getByRole('button', { name: /Start the workday/ }).click();
    await page.getByRole('dialog', { name: 'New routine' })
      .getByRole('button', { name: 'Save' })
      .click();

    const saved = page.getByRole('listitem').filter({ hasText: 'Start the workday' });
    await expect(saved).toBeVisible();
    const routines = await storedRoutines(page);
    expect(routines).toHaveLength(1);
    expect(routines[0].name).toBe('Start the workday');
    expect(routines[0].trigger).toMatchObject({ type: 'schedule', time: '09:00', days: [1, 2, 3, 4, 5] });
  });

  test('embedUrl action with a javascript: URL shows an error and no iframe', async ({ page }) => {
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

    // Run it: the embedUrl action fails sanitization, so the result dialog says
    // so and renders no iframe.
    await page.getByRole('button', { name: 'Run Unsafe Embed' }).click();

    const result = page.getByRole('dialog', { name: 'Routine result' });
    await expect(result).toBeVisible();
    await expect(result.getByText("This link can't be opened here")).toBeVisible();
    await expect(page.locator('iframe')).toHaveCount(0);
  });
});
