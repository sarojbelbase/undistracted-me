/**
 * Settings → Notch end-to-end tests.
 *
 * Covers the Notch settings tab:
 *  1. The tab lists the ten default modules in order, with Bookmarks, Countdown
 *     and Rain sound in the "Off" group and switched off.
 *  2. The position picker offers four edges and persists the chosen edge.
 *  3. Turning the master Notch switch off hides the Position row and every
 *     row after it, and does not render the module list.
 *  4. The sortable list reorders with the keyboard and persists the order.
 *  5. Turning a module off moves it to "Off"; turning it back on appends it.
 *  6. The per-module options panel opens from the chevron and persists values.
 *  7. The behaviour rows persist the trigger and the density.
 *  8. Reset Notch restores the default module order and behaviour.
 *
 * Module order is read from the accessible names of the reorder handles, so
 * the assertions do not depend on layout or CSS. The "Off" group is found by
 * its heading, and its rows are static (no reorder handle).
 */

import { test, expect } from '@playwright/test';
import { asExtension } from '../asExtension.js';

test.use({ viewport: { width: 1440, height: 900 } });

// ── Fixtures ──────────────────────────────────────────────────────────────────

/** Module ids and labels: the default order, then the ones that start off. */
const MODULES = [
  { id: 'actions', label: 'Quick actions' },
  { id: 'pomodoro', label: 'Focus timer' },
  { id: 'events', label: 'Events' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'alerts', label: 'Recent notifications' },
  { id: 'media', label: 'Now playing' },
  { id: 'budget', label: 'Time on this site' },
  { id: 'topSites', label: 'Top sites' },
  { id: 'date', label: 'Date' },
  { id: 'weather', label: 'Weather' },
  { id: 'bookmarks', label: 'Bookmarks' },
  { id: 'countdown', label: 'Countdown' },
  { id: 'rain', label: 'Rain sound' },
];

/** DEFAULT_MODULES, in order. */
const DEFAULT_IDS = [
  'actions',
  'pomodoro',
  'events',
  'tasks',
  'alerts',
  'media',
  'budget',
  'topSites',
  'date',
  'weather',
];

/** Quick actions always come first, so they are not in the list to sort. */
const DEFAULT_LABELS = MODULES.filter((m) => m.id !== 'actions' && DEFAULT_IDS.includes(m.id)).map((m) => m.label);

/** The opt-in modules that start in the "Off" group. */
const OPT_IN_LABELS = ['Bookmarks', 'Countdown', 'Rain sound'];

const DEFAULT_BEHAVIOR = {
  trigger: 'hover',
  alerts: 'peek',
  density: 'cozy',
};

/** Settings seeded into localStorage on every test. */
const SEEDED_SETTINGS = {
  quickTourSeenVersion: '5.3.0',
  whatsNewSeenVersion: '5.3.0',
  notchEnabled: true,
  notchPosition: 'top',
  notchModules: [...DEFAULT_IDS],
  notchOptions: {},
  notchBehavior: { ...DEFAULT_BEHAVIOR },
};

const labelFor = (id) => MODULES.find((m) => m.id === id).label;

// ── Helpers ───────────────────────────────────────────────────────────────────

/** The Notch tab's scrollable body. */
function notchPanel(page) {
  return page.getByRole('tabpanel', { name: 'Notch' });
}

/** The "Off" group's container, identified by its heading. */
function hiddenGroup(page) {
  return notchPanel(page).locator('.um-sort:has(.um-notch-hidden)');
}

/**
 * Seed settings (and a single Clock instance so the default widget grid does
 * not mount its network requests), open Settings and switch to the Notch tab.
 */
async function openNotchTab(page, settings = {}) {
  const seeded = { ...SEEDED_SETTINGS, ...settings };
  await page.addInitScript(asExtension);
  await page.addInitScript((settings) => {
    localStorage.setItem('app_mode', 'dark');
    localStorage.setItem('language', 'en');
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: settings,
      version: 0,
    }));
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: {} },
      version: 0,
    }));
  }, seeded);

  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Settings', exact: true }).waitFor({ state: 'visible', timeout: 5000 });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Notch', exact: true }).click();
}

/**
 * The enabled module labels in rendered order. The SortableList reorder handle
 * is the only button named "Reorder <label>. Position <i> of <n>", so its
 * order is the active module order. "Off" rows have no handle.
 */
async function moduleOrder(page) {
  const labels = await notchPanel(page)
    .getByRole('button', { name: /^Reorder / })
    .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  return labels.map((name) => name.match(/^Reorder (.+)\. Position \d+ of \d+$/)[1]);
}

/** The "Off" group's switches, top to bottom. */
async function hiddenModules(page) {
  return hiddenGroup(page).getByRole('switch').evaluateAll((els) =>
    els.map((el) => ({
      label: el.getAttribute('aria-label'),
      checked: el.getAttribute('aria-checked') === 'true',
    })),
  );
}

/** The persisted settings state. */
async function storedSettings(page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('undistracted_settings');
    return raw ? JSON.parse(raw).state : {};
  });
}

/** A module's Toggle, scoped to the Notch tab. Module labels are unique. */
function moduleToggle(page, label) {
  return notchPanel(page).getByRole('switch', { name: label, exact: true });
}

/** SortableList's polite live region (the only one in the module list). */
function liveRegion(page) {
  return notchPanel(page).locator('.um-sr-only[role="status"]');
}

/** A module row's reorder handle at a given 1-based position. */
function reorderHandle(page, label, position, total = DEFAULT_LABELS.length) {
  return notchPanel(page).getByRole('button', {
    name: `Reorder ${label}. Position ${position} of ${total}`,
    exact: true,
  });
}

// ─────────────────────────────────────────────────────────────────────────────

test.describe('Settings: Notch', () => {
  test('lists the ten default modules in order and the three opt-in modules hidden', async ({ page }) => {
    await openNotchTab(page);

    const panel = notchPanel(page);
    await expect(panel.getByText('What to show', { exact: true })).toBeVisible();

    expect(await moduleOrder(page)).toEqual(DEFAULT_LABELS);

    for (const label of DEFAULT_LABELS) {
      await expect(moduleToggle(page, label)).toBeVisible();
      await expect(moduleToggle(page, label)).toHaveAttribute('aria-checked', 'true');
    }

    await expect(hiddenGroup(page).getByText('Off', { exact: true })).toBeVisible();
    expect(await hiddenModules(page)).toEqual(
      OPT_IN_LABELS.map((label) => ({ label, checked: false })),
    );
  });

  test('the position picker offers four edges and persists the choice', async ({ page }) => {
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

  test('turning the notch off hides the position row and the module list', async ({ page }) => {
    await openNotchTab(page);

    const panel = notchPanel(page);
    await expect(panel.getByRole('radiogroup', { name: 'Notch position' })).toBeVisible();
    expect(await moduleOrder(page)).toEqual(DEFAULT_LABELS);

    await panel.getByRole('switch', { name: 'Notch', exact: true }).click();

    // The enable switch flips and everything below it disappears.
    await expect(panel.getByRole('switch', { name: 'Notch', exact: true }))
      .toHaveAttribute('aria-checked', 'false');
    await expect(panel.getByRole('radiogroup', { name: 'Notch position' })).toHaveCount(0);
    await expect(panel.getByRole('radiogroup', { name: 'Opens on' })).toHaveCount(0);
    await expect(panel.getByRole('radiogroup', { name: 'Notch notifications' })).toHaveCount(0);
    await expect(panel.getByRole('radiogroup', { name: 'Size' })).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Reset Notch', exact: true })).toHaveCount(0);
    await expect(hiddenGroup(page)).toHaveCount(0);
    expect(await moduleOrder(page)).toEqual([]);

    const stored = await storedSettings(page);
    expect(stored.notchEnabled).toBe(false);
  });

  test('the sortable list reorders with the keyboard and persists the order', async ({ page }) => {
    await openNotchTab(page);

    const handle = reorderHandle(page, 'Tasks', 3);
    await expect(handle).toHaveAttribute('aria-pressed', 'false');

    // Space grabs the row.
    await handle.focus();
    await handle.press('Space');
    await expect(handle).toHaveAttribute('aria-pressed', 'true');
    await expect(liveRegion(page)).toHaveText(
      'Tasks grabbed at position 3 of 9. Use the arrow keys to move, Space to drop.',
    );

    // ArrowDown moves it one slot and announces the move.
    await page.keyboard.press('ArrowDown');
    await expect(reorderHandle(page, 'Tasks', 4)).toBeFocused();
    await expect(liveRegion(page)).toHaveText('Tasks at position 4 of 9');

    // Space drops it.
    await page.keyboard.press('Space');
    await expect(reorderHandle(page, 'Tasks', 4)).toHaveAttribute('aria-pressed', 'false');
    await expect(liveRegion(page)).toHaveText('Tasks dropped at position 4 of 9');

    const expectedLabels = ['Focus timer', 'Events', 'Recent notifications', 'Tasks', 'Now playing',
      'Time on this site', 'Top sites', 'Date', 'Weather'];
    expect(await moduleOrder(page)).toEqual(expectedLabels);

    const stored = await storedSettings(page);
    expect(stored.notchModules).toEqual([
      'actions',
      'pomodoro',
      'events',
      'alerts',
      'tasks',
      'media',
      'budget',
      'topSites',
      'date',
      'weather',
    ]);
  });

  test('the sortable list reorders with a mouse drag and persists the order', async ({ page }) => {
    await openNotchTab(page);

    const tasks = notchPanel(page).getByRole('button', { name: /^Reorder Tasks\./ });
    const events = notchPanel(page).getByRole('button', { name: /^Reorder Events\./ });
    await expect(tasks).toHaveAttribute('aria-label', 'Reorder Tasks. Position 3 of 9');

    // The module list sits below the fold in the settings panel; scroll the
    // handles into view before reading their boxes and driving the mouse.
    await tasks.scrollIntoViewIfNeeded();
    const from = await tasks.boundingBox();
    const to = await events.boundingBox();
    expect(from).not.toBeNull();
    expect(to).not.toBeNull();

    // Drag the Tasks handle up past the Events row's midpoint in small steps so
    // SortableList sees the pointer stream it listens to.
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 - 8, { steps: 8 });

    // Let the drag state re-render before the release commits it.
    await page.waitForTimeout(100);
    await page.mouse.up();

    // SortableList commits after a 170 ms settle.
    await page.waitForTimeout(200);

    const expectedLabels = ['Focus timer', 'Tasks', 'Events', 'Recent notifications', 'Now playing',
      'Time on this site', 'Top sites', 'Date', 'Weather'];
    expect(await moduleOrder(page)).toEqual(expectedLabels);

    const stored = await storedSettings(page);
    expect(stored.notchModules).toEqual([
      'actions',
      'pomodoro',
      'tasks',
      'events',
      'alerts',
      'media',
      'budget',
      'topSites',
      'date',
      'weather',
    ]);
  });

  test('turning a module off moves it to "Off" and back on appends it', async ({ page }) => {
    await openNotchTab(page);

    const focus = moduleToggle(page, labelFor('pomodoro'));
    await expect(focus).toHaveAttribute('aria-checked', 'true');

    await focus.click();

    // The remaining active order is unchanged, minus the disabled module.
    expect(await moduleOrder(page)).toEqual(
      DEFAULT_LABELS.filter((label) => label !== labelFor('pomodoro')),
    );

    // It now sits in the "Off" group, switched off.
    expect(await hiddenModules(page)).toEqual([
      { label: 'Focus timer', checked: false },
      { label: 'Bookmarks', checked: false },
      { label: 'Countdown', checked: false },
      { label: 'Rain sound', checked: false },
    ]);

    const disabled = await storedSettings(page);
    expect(disabled.notchModules).not.toContain('pomodoro');
    expect(disabled.notchModules).toEqual(DEFAULT_IDS.filter((id) => id !== 'pomodoro'));

    // Turning it back on appends it after the active modules.
    await moduleToggle(page, labelFor('pomodoro')).click();
    await expect(moduleToggle(page, labelFor('pomodoro'))).toHaveAttribute('aria-checked', 'true');

    const expectedLabels = [
      ...DEFAULT_LABELS.filter((label) => label !== labelFor('pomodoro')),
      labelFor('pomodoro'),
    ];
    expect(await moduleOrder(page)).toEqual(expectedLabels);

    const enabled = await storedSettings(page);
    expect(enabled.notchModules).toEqual([
      ...DEFAULT_IDS.filter((id) => id !== 'pomodoro'),
      'pomodoro',
    ]);
  });

  test('the module options panel opens from the chevron and persists a value', async ({ page }) => {
    await openNotchTab(page);

    const panel = notchPanel(page);
    const chevron = panel.getByRole('button', { name: 'Events options', exact: true });
    await expect(chevron).toHaveAttribute('aria-expanded', 'false');

    await chevron.click();
    await expect(chevron).toHaveAttribute('aria-expanded', 'true');

    const optionsPanel = panel.locator('.um-notch-opts[data-open]');
    const shown = optionsPanel.getByRole('radiogroup', { name: 'How many' });
    await expect(shown).toBeVisible();
    await expect(shown.getByRole('radio', { name: '1', exact: true }))
      .toHaveAttribute('aria-checked', 'true');

    await shown.getByRole('radio', { name: '2', exact: true }).click();
    await expect(shown.getByRole('radio', { name: '2', exact: true }))
      .toHaveAttribute('aria-checked', 'true');

    const stored = await storedSettings(page);
    expect(stored.notchOptions).toEqual({ events: { count: 2 } });

    // Closing the panel restores its collapsed state.
    await chevron.click();
    await expect(chevron).toHaveAttribute('aria-expanded', 'false');
  });

  test('the behaviour rows persist the trigger and the density', async ({ page }) => {
    await openNotchTab(page);

    const panel = notchPanel(page);

    const openOn = panel.getByRole('radiogroup', { name: 'Opens on' });
    await expect(openOn.getByRole('radio', { name: 'Hover', exact: true }))
      .toHaveAttribute('aria-checked', 'true');
    await openOn.getByRole('radio', { name: 'Click', exact: true }).click();
    await expect(openOn.getByRole('radio', { name: 'Click', exact: true }))
      .toHaveAttribute('aria-checked', 'true');

    const density = panel.getByRole('radiogroup', { name: 'Size' });
    await expect(density.getByRole('radio', { name: 'Normal', exact: true }))
      .toHaveAttribute('aria-checked', 'true');
    await density.getByRole('radio', { name: 'Slim', exact: true }).click();
    await expect(density.getByRole('radio', { name: 'Slim', exact: true }))
      .toHaveAttribute('aria-checked', 'true');

    const stored = await storedSettings(page);
    expect(stored.notchBehavior.trigger).toBe('click');
    expect(stored.notchBehavior.density).toBe('compact');
    expect(stored.notchBehavior).toEqual({ ...DEFAULT_BEHAVIOR, trigger: 'click', density: 'compact' });
  });

  test('Reset Notch restores the default modules and behaviour', async ({ page }) => {
    await openNotchTab(page);

    const panel = notchPanel(page);
    await moduleToggle(page, labelFor('media')).click();
    await panel.getByRole('radiogroup', { name: 'Size' })
      .getByRole('radio', { name: 'Slim', exact: true }).click();

    const changed = await storedSettings(page);
    expect(changed.notchModules).not.toContain('media');
    expect(changed.notchBehavior.density).toBe('compact');

    await panel.getByRole('button', { name: 'Reset Notch', exact: true }).click();

    expect(await moduleOrder(page)).toEqual(DEFAULT_LABELS);
    await expect(moduleToggle(page, labelFor('media'))).toHaveAttribute('aria-checked', 'true');
    expect(await hiddenModules(page)).toEqual(
      OPT_IN_LABELS.map((label) => ({ label, checked: false })),
    );

    const stored = await storedSettings(page);
    expect(stored.notchModules).toEqual(DEFAULT_IDS);
    expect(stored.notchBehavior).toEqual(DEFAULT_BEHAVIOR);
  });
});
