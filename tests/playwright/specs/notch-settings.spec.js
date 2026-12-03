/**
 * Settings → Notch end-to-end tests.
 *
 * Covers the 5.2.0 Notch tab:
 *  1. The tab lists all eight modules (Clock and date, Weather, Pomodoro,
 *     Top sites, Quick actions, Tasks, Events, Bookmarks).
 *  2. The position control offers Top / Bottom / Left / Right and persists the
 *     chosen edge.
 *  3. Turning the notch off hides the position row; the module list stays so
 *     modules can be configured ahead of time.
 *  4. The up/down buttons reorder the active module list (and the first/last
 *     rows cannot move past the ends).
 *  5. Turning a module off sends it to the bottom of the list with its reorder
 *     buttons disabled; turning it back on restores it at the end of the active
 *     modules.
 *
 * The module order is read from the module switches' accessible names, so the
 * assertions do not depend on layout or CSS.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

// ── Fixtures ──────────────────────────────────────────────────────────────────

const MODULE_LABELS = [
  'Clock and date',
  'Weather',
  'Pomodoro',
  'Top sites',
  'Quick actions',
  'Tasks',
  'Events',
  'Bookmarks',
];

const MODULE_IDS = [
  'clock',
  'weather',
  'pomodoro',
  'topSites',
  'actions',
  'tasks',
  'events',
  'bookmarks',
];

// ── Helpers ───────────────────────────────────────────────────────────────────

/** The Notch tab's scrollable body. */
function notchPanel(page) {
  return page.getByRole('tabpanel', { name: 'Notch' });
}

/**
 * Seed settings (and a single Clock instance so the default widget grid does
 * not mount its network requests), open Settings and switch to the Notch tab.
 */
async function openNotchTab(page, settings = {}) {
  await page.addInitScript((settings) => {
    localStorage.setItem('app_mode', 'dark');
    localStorage.setItem('language', 'en');
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: {
        quickTourSeenVersion: '5.2.0',
        whatsNewSeenVersion: '5.2.0',
        ...settings,
      },
      version: 0,
    }));
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: {} },
      version: 0,
    }));
  }, settings);

  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Settings', exact: true }).waitFor({ state: 'visible', timeout: 5000 });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Notch', exact: true }).click();
}

/**
 * Module labels in rendered top-to-bottom order. Each module row ends in a
 * Toggle named after the module, so the switch order is the row order. The
 * notch enable switch is also inside the panel and is filtered out.
 */
async function moduleOrder(page) {
  const names = await notchPanel(page).getByRole('switch').evaluateAll(
    (els) => els.map((el) => el.getAttribute('aria-label')),
  );
  return names.filter((name) => name !== 'Notch');
}

/** The persisted settings state. */
async function storedSettings(page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('undistracted_settings');
    return raw ? JSON.parse(raw).state : {};
  });
}

/** A module's Toggle, scoped to the Notch tab. */
function moduleToggle(page, label) {
  return notchPanel(page).getByRole('switch', { name: label, exact: true });
}

/**
 * Click a reorder button, then move the pointer off the row. Reordering swaps
 * the row under the pointer, which can leave a hover tooltip (a portal with
 * `pointer-events: auto`) overlapping the next row's button.
 */
async function clickReorder(page, name) {
  await notchPanel(page).getByRole('button', { name }).click();
  await page.mouse.move(0, 0);
  await expect(page.locator('div.shadow-xl.flex.flex-col.w-max')).toHaveCount(0);
}

// ─────────────────────────────────────────────────────────────────────────────

test.describe('Settings: Notch', () => {
  test('the Notch tab lists all eight modules in their default order', async ({ page }) => {
    await openNotchTab(page);

    const panel = notchPanel(page);
    await expect(panel.getByText('Modules', { exact: true })).toBeVisible();

    for (const label of MODULE_LABELS) {
      await expect(moduleToggle(page, label)).toBeVisible();
      await expect(moduleToggle(page, label)).toHaveAttribute('aria-checked', 'true');
    }

    expect(await moduleOrder(page)).toEqual(MODULE_LABELS);
  });

  test('the position control offers four edges and persists the choice', async ({ page }) => {
    await openNotchTab(page);

    const group = notchPanel(page).getByRole('radiogroup', { name: 'Notch position' });
    await expect(group).toBeVisible();

    for (const edge of ['Top', 'Bottom', 'Left', 'Right']) {
      await expect(group.getByRole('radio', { name: edge, exact: true })).toBeVisible();
    }

    // The default is Top.
    await expect(group.getByRole('radio', { name: 'Top', exact: true }))
      .toHaveAttribute('aria-checked', 'true');

    await group.getByRole('radio', { name: 'Bottom', exact: true }).click();
    await expect(group.getByRole('radio', { name: 'Bottom', exact: true }))
      .toHaveAttribute('aria-checked', 'true');
    await expect(group.getByRole('radio', { name: 'Top', exact: true }))
      .toHaveAttribute('aria-checked', 'false');

    const stored = await storedSettings(page);
    expect(stored.notchPosition).toBe('bottom');
  });

  test('turning the notch off hides the position row but keeps the module list', async ({ page }) => {
    await openNotchTab(page);

    const panel = notchPanel(page);
    await expect(panel.getByRole('radiogroup', { name: 'Notch position' })).toBeVisible();

    await panel.getByRole('switch', { name: 'Notch', exact: true }).click();

    // The enable switch flips and the position row disappears.
    await expect(panel.getByRole('switch', { name: 'Notch', exact: true }))
      .toHaveAttribute('aria-checked', 'false');
    await expect(panel.getByRole('radiogroup', { name: 'Notch position' })).toHaveCount(0);

    // The module list is always rendered so modules can be pre-configured.
    expect(await moduleOrder(page)).toEqual(MODULE_LABELS);

    const stored = await storedSettings(page);
    expect(stored.notchEnabled).toBe(false);
  });

  test('the up and down buttons reorder the active modules', async ({ page }) => {
    await openNotchTab(page);

    const panel = notchPanel(page);
    // The first row cannot move up and the last cannot move down.
    await expect(panel.getByRole('button', { name: 'Move Clock and date up' })).toBeDisabled();
    await expect(panel.getByRole('button', { name: 'Move Bookmarks down' })).toBeDisabled();

    // Move Weather above Clock and date.
    await clickReorder(page, 'Move Weather up');
    expect(await moduleOrder(page)).toEqual([
      'Weather',
      'Clock and date',
      'Pomodoro',
      'Top sites',
      'Quick actions',
      'Tasks',
      'Events',
      'Bookmarks',
    ]);

    const reordered = await storedSettings(page);
    expect(reordered.notchModules.slice(0, 2)).toEqual(['weather', 'clock']);

    // Move it back down.
    await clickReorder(page, 'Move Weather down');
    expect(await moduleOrder(page)).toEqual(MODULE_LABELS);

    const restored = await storedSettings(page);
    expect(restored.notchModules).toEqual(MODULE_IDS);
  });

  test('turning a module off moves it to the bottom with reorder disabled', async ({ page }) => {
    await openNotchTab(page);

    const panel = notchPanel(page);
    const pomodoro = moduleToggle(page, 'Pomodoro');
    await expect(pomodoro).toHaveAttribute('aria-checked', 'true');

    await pomodoro.click();
    await expect(pomodoro).toHaveAttribute('aria-checked', 'false');

    // Disabled modules trail the active list.
    expect(await moduleOrder(page)).toEqual([
      'Clock and date',
      'Weather',
      'Top sites',
      'Quick actions',
      'Tasks',
      'Events',
      'Bookmarks',
      'Pomodoro',
    ]);
    await expect(panel.getByRole('button', { name: 'Move Pomodoro up' })).toBeDisabled();
    await expect(panel.getByRole('button', { name: 'Move Pomodoro down' })).toBeDisabled();

    const disabled = await storedSettings(page);
    expect(disabled.notchModules).not.toContain('pomodoro');

    // Turning it back on appends it after the active modules.
    await pomodoro.click();
    await expect(pomodoro).toHaveAttribute('aria-checked', 'true');
    expect(await moduleOrder(page)).toEqual([
      'Clock and date',
      'Weather',
      'Top sites',
      'Quick actions',
      'Tasks',
      'Events',
      'Bookmarks',
      'Pomodoro',
    ]);

    const enabled = await storedSettings(page);
    expect(enabled.notchModules).toEqual([
      'clock',
      'weather',
      'topSites',
      'actions',
      'tasks',
      'events',
      'bookmarks',
      'pomodoro',
    ]);
  });
});
