/**
 * Release sweep: walks the app and presses everything once, as a person would.
 * Every test fails on an uncaught page error or a console.error. Nothing leaves
 * localhost: outside requests and the dev server's proxies are answered here.
 */
import { test as base, expect } from '@playwright/test';
import { asExtension } from '../asExtension.js';
import { latest } from '../../../changelog/index.js';

const VERSION = latest.version.replace(/^v/, '');
const refused = (url) => {
  const u = new URL(url || 'http://localhost');
  return u.hostname !== 'localhost' || /^\/(np-api|ml-api|rss|auth)\/|^\/(favicon\/?|suggest)$/.test(u.pathname);
};
const FEED = JSON.stringify({ items: [1, 2, 3].map((n) => ({ title: `Sweep headline ${n}`, link: `https://example.com/${n}`, source: 'BBC', pubDate: new Date().toISOString() })) });

const test = base.extend({
  errors: [async ({ context }, use) => {
    const errors = [];
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (!refused(url)) return route.continue();
      if (new URL(url).pathname === '/rss/feed') return route.fulfill({ contentType: 'application/json', body: FEED });
      return route.fulfill({ status: 503, body: '' });
    });
    context.on('weberror', (e) => errors.push(`uncaught: ${e.error().stack ?? e.error().message}`));
    context.on('console', (m) => {
      const text = m.text();
      // Not the app's own: the browser's lines for what was refused or offline, and Vite's socket.
      if (m.type() !== 'error' || text.startsWith("WebSocket connection to 'ws://localhost")) return;
      if (text.startsWith('Failed to load resource') && (refused(m.location().url) || text.includes('ERR_INTERNET_DISCONNECTED'))) return;
      errors.push(`console.error: ${text}`);
    });
    await use(errors);
    expect(errors, 'uncaught errors and console.error').toEqual([]);
  }, { auto: true }],
});

// Whole journeys on the dev server take longer than the config's 20 s.
test.describe.configure({ timeout: 60_000 });

/** What asExtension leaves out: change events, block rules and tabs. */
function moreChrome() {
  const listeners = new Set();
  const { local } = window.chrome.storage;
  const set = local.set;
  local.set = (values, done) => {
    let old = {};
    local.get(Object.keys(values), (found) => { old = found; });
    const changes = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { oldValue: old[k], newValue: structuredClone(v) }]));
    return set(values, done).then(() => listeners.forEach((f) => f(changes, 'local')));
  };
  window.chrome.storage.onChanged = { addListener: (f) => listeners.add(f), removeListener: (f) => listeners.delete(f) };
  window.chrome.declarativeNetRequest = { getDynamicRules: async () => [], updateDynamicRules: async () => {} };
  const nothing = async () => {};
  window.chrome.tabs = { query: async () => [{ id: 1, url: 'https://example.com/page', title: 'Sweep page' }], create: nothing, update: nothing, reload: nothing };
}

async function open(page, { widgets = ['clock'], settings = {}, storage = {}, mirror, ext = false, path = '/', ready = '.react-grid-item' } = {}) {
  if (ext) { await page.addInitScript(asExtension); await page.addInitScript(moreChrome); }
  if (mirror) await page.addInitScript((values) => window.chrome.storage.local.set(values), mirror);
  await page.addInitScript((data) => {
    try {
      // Seed once, so a reload keeps what the test did.
      if (window.top !== window || sessionStorage.getItem('__sweep')) return;
      sessionStorage.setItem('__sweep', '1');
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    } catch { /* the browser's own error page has no storage */ }
  }, {
    showWidgets: 'true', app_mode: settings.mode ?? 'dark', language: 'en',
    widget_instances: { state: { instances: widgets.map((type) => ({ id: type, type })), widgetSettings: {} }, version: 0 },
    undistracted_settings: { state: { quickTourSeenVersion: VERSION, whatsNewSeenVersion: VERSION, ...settings }, version: 0 },
    ...storage,
  });
  await page.goto(path);
  if (ready) await page.locator(ready).first().waitFor({ timeout: 15000 });
}

// The full screen note is a div with the dialog role, not a <dialog>.
const dialogs = (page) => page.locator('dialog[open], div[role=dialog][aria-label="Notes"]');
const cards = (page) => page.locator('.react-grid-item');
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const fill = (page, name, text) => dialogs(page).last().getByRole('textbox', { name }).fill(text);
const press = (page, name) => button(dialogs(page).last(), name).click();
const pause = (page, ms = 250) => page.waitForTimeout(ms);
const confirm = (page) => page.getByRole('menuitem', { name: 'Click again to confirm' }).click();

/** Escape until only `left` dialogs are on screen. */
async function escape(page, left = 0) {
  await page.keyboard.press('Escape');
  const discard = button(page, 'Discard');
  if (await discard.isVisible()) await discard.click();
  await expect(dialogs(page), 'Escape closes the dialog').toHaveCount(left);
}

const SKIP = /connect|sign[ -]?(in|out)|export|import|get the extension|remove|delete|unblock|reset|widget options|copy|tour/i;

/** Clicks each button in `scope` once by name and closes whatever it opened. */
async function pressAll(page, scope, skip = SKIP) {
  const depth = await dialogs(page).count();
  const done = [];
  while (done.length < 60 && await scope.isVisible()) {
    const list = scope.locator('button:visible:not([role=switch], [role=tab], [disabled], [inert] *)');
    const names = await list.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.textContent.trim()));
    const i = names.findIndex((n) => !skip.test(n) && !done.includes(n));
    if (i < 0) break;
    done.push(names[i]);
    await list.nth(i).click({ timeout: 4000 });
    await pause(page);
    const popups = page.locator('[role=listbox]:visible, [role=menu]:visible:not([aria-label=Results])');
    if (await dialogs(page).count() > depth || await popups.count()) await escape(page, depth);
  }
}

async function toggleAll(scope) {
  const names = await scope.locator('[role=switch]:visible:not([inert] *, [disabled])').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  // Browser history asks for a permission the fake extension does not grant.
  for (const name of names.filter((n) => n !== 'Browser history')) {
    const sw = scope.getByRole('switch', { name, exact: true }).first();
    const was = await sw.getAttribute('aria-checked');
    for (const want of [was === 'true' ? 'false' : 'true', was]) {
      await sw.click({ timeout: 4000 });
      await expect.soft(sw, `toggle "${name}"`).toHaveAttribute('aria-checked', want, { timeout: 2000 });
    }
  }
}

async function menu(page, i, item) {
  await cards(page).nth(i).hover();
  await button(cards(page).nth(i), 'Widget options').click();
  await page.getByRole('menuitem', { name: item }).click();
}

async function rowMenu(page, scope, item) {
  const more = button(scope, 'More actions').first();
  await more.hover({ force: true }); // a row shows its actions under the pointer
  await more.click();
  await page.getByRole('menuitem', { name: item }).click();
}

async function openSettings(page, tab) {
  await button(page, 'Settings').click();
  await page.locator(`#settings-tab-${tab}`).click();
  const panel = page.locator(`#settings-panel-${tab}`);
  await expect.poll(() => panel.innerText().then((t) => t.trim().length)).toBeGreaterThan(0);
  return panel;
}

// ── Widgets: [title, has a Settings menu item, card buttons that open a dialog] ──
const WIDGETS = {
  clock: ['Clock', true], dateToday: ['Date', true], progress: ['Progress', true],
  countdown: ['Countdown', false, ['All countdowns', 'New countdown']], events: ['Events', true, ['New event']],
  calendar: ['Calendar', true, [/^Add event on/]], pomodoro: ['Focus timer', true, ['Focus history']],
  notes: ['Notes', true, ['Open in full screen']], weather: ['Weather', true, ['Pick a city']],
  bookmark: ['Bookmark', true, ['Add bookmark']], quickAccess: ['Top sites', false], media: ['Now playing', true],
  stock: ['Stocks', true, ['Open holdings', 'Add stock']], occasions: ['Special days', true, ['Add a special day']],
  dailys: ['Daily read', true], rss: ['News', true], expense: ['Expenses', true, ['Recent expenses', 'Add expense']],
  pocket: ['Pocket', true, ['Open Pocket', 'Save to Pocket']], tasks: ['Tasks', false, ['Open tasks', 'Add task']],
  watcher: ['Page Watcher', false], subscriptions: ['Subscriptions', true, ['Open subscriptions', 'Add subscription']],
};
const ALL = Object.keys(WIDGETS);
const NOT_ON_WEB = ['quickAccess', 'watcher'];

for (const [type, [title, hasSettings, openers = []]] of Object.entries(WIDGETS)) {
  test(`${type}: menu, settings, duplicate, resize, remove and undo`, async ({ page }) => {
    await open(page, { widgets: [type] });
    // Now playing has no Settings item in a build without a Spotify client id.
    const settingsItem = page.getByRole('menuitem', { name: 'Settings' });
    if (hasSettings) {
      await cards(page).hover();
      await button(cards(page), 'Widget options').click();
      await expect(page.getByRole('menu')).toBeVisible();
    }
    if (hasSettings && type === 'media' && !(await settingsItem.count())) await page.keyboard.press('Escape');
    else if (hasSettings) {
      await settingsItem.click();
      await expect(dialogs(page)).toHaveCount(1);
      await pause(page, 500);
      await toggleAll(dialogs(page));
      await escape(page);
    }
    await menu(page, 0, 'Duplicate');
    await expect(cards(page)).toHaveCount(2);
    await button(page, 'Arrange').click();
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
      await cards(page).first().focus();
      await page.keyboard.press(`Shift+${key}`);
    }
    await expect(cards(page).first()).toHaveAttribute('aria-label', /, \d+ by \d+/);
    await page.keyboard.press('Escape');
    await menu(page, 1, 'Remove widget');
    await confirm(page);
    await expect(cards(page)).toHaveCount(1);
    await expect(page.getByText(`${title} removed.`)).toBeVisible();
    await button(page, 'Undo').click();
    await expect(cards(page)).toHaveCount(2);
    await page.reload();
    await expect(cards(page)).toHaveCount(2);
  });

  test(`${type}: card buttons, expanded view and dialogs`, async ({ page }) => {
    await open(page, { widgets: [type], ext: NOT_ON_WEB.includes(type) });
    await pause(page, 500);
    for (const name of openers) {
      await cards(page).first().getByRole('button', { name, exact: typeof name === 'string' }).first().click();
      await expect(dialogs(page), `${name} opens a dialog`).toHaveCount(1, { timeout: 10000 });
      await pause(page, 400);
      for (const tab of await dialogs(page).locator('[role=tab]:visible, [role=radio]:visible').all()) {
        if (await tab.isVisible()) await tab.click({ timeout: 4000 });
      }
      await escape(page);
    }
    await pressAll(page, cards(page).first());
  });
}

test('pocket: removing the only one still offers Undo', async ({ page }) => {
  await open(page, { widgets: ['pocket', 'clock'] });
  await pause(page, 800);
  await menu(page, 0, 'Remove widget');
  await confirm(page);
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByText('Pocket removed.')).toBeVisible();
});

// ── One real item each: add, edit, reload, delete ────────────────────────────
test('task: add, edit, reload, delete and undo', async ({ page }) => {
  await open(page, { widgets: ['tasks'] });
  await button(cards(page), 'Add task').click();
  await fill(page, 'Task', 'Sweep task');
  await press(page, 'Add task');
  await button(cards(page), 'Open tasks').click();
  await dialogs(page).getByText('Sweep task').dblclick();
  await fill(page, 'Edit task', 'Sweep task edited');
  await page.keyboard.press('Enter');
  await escape(page);
  await page.reload();
  await expect(cards(page).getByText('Sweep task edited')).toBeVisible();
  await button(cards(page), 'Open tasks').click();
  const row = dialogs(page).getByText('Sweep task edited');
  await row.hover();
  await button(dialogs(page), 'Delete task').click();
  await expect(row).toHaveCount(0);
  await button(page, 'Undo').click();
  await expect(row).toBeVisible();
});

/** The shared add dialog. A date is written into the name, as a person may do. */
const DATED = [
  // kind, widget, add button, name field, typed, submit, where the saved item is edited
  ['event', 'events', 'New event', 'Name', 'Sweep review', 'Add event', async (page) => {
    await cards(page).getByRole('button', { name: /^View all/ }).click();
    return dialogs(page).first();
  }],
  ['countdown', 'countdown', 'New countdown', 'Name', 'Sweep trip 31 Dec 2031', 'Add countdown', async (page) => {
    await button(cards(page), 'All countdowns').click();
    return dialogs(page).first();
  }],
  ['special day', 'occasions', 'Add a special day', 'Whose birthday', 'Sweepa 14 March', 'Add special day', async (page) => {
    await menu(page, 0, 'Settings');
    return dialogs(page).first();
  }],
];
for (const [kind, type, add, label, text, submit, where] of DATED) {
  test(`${kind}: add, edit, reload and delete`, async ({ page }) => {
    const name = text.replace(/ \d.*/, '');
    // A past event puts "View all" on the Events card, the way into its full list.
    await open(page, { widgets: [type], storage: kind === 'event' ? { widget_events: [{ id: 1, title: 'Old', startDate: '2020-01-01' }] } : {} });
    await button(cards(page), add).click();
    await fill(page, label, text);
    await press(page, submit);
    await expect(dialogs(page)).toHaveCount(0);
    await page.reload();
    await expect(cards(page).getByText(name).first()).toBeVisible();
    const view = await where(page);
    await view.getByText(name).first().hover();
    if (kind === 'event') await rowMenu(page, view, 'Edit');
    else await view.getByRole('button', { name: /^Edit / }).first().click();
    await fill(page, label, `${name} two`);
    await press(page, 'Save changes');
    const renamed = view.getByText(`${name} two`);
    await renamed.first().hover();
    if (kind === 'special day') await view.getByRole('button', { name: /^Remove / }).click();
    else await rowMenu(page, view, /^Remove/);
    const again = page.getByRole('button', { name: 'Click again to confirm' });
    if (await again.isVisible()) await again.click();
    await expect(renamed).toHaveCount(0);
    await page.reload();
    await expect(cards(page).first()).toBeVisible();
    await expect(page.getByText(`${name} two`)).toHaveCount(0);
  });
}

test('event: a lone local event can be edited from its card', async ({ page }) => {
  await open(page, { widgets: ['events'], storage: { widget_events: [{ id: 1, title: 'Sweep typo', startDate: '2031-01-01' }] } });
  await cards(page).getByText('Sweep typo').hover();
  await button(cards(page), 'More actions').click();
  await expect(page.getByRole('menuitem', { name: 'Edit' }).or(button(cards(page), 'Edit')).first(), 'a way to edit it').toBeVisible();
});

test('note: write, add a second, reload, edit in full screen, delete', async ({ page }) => {
  await open(page, { widgets: ['notes'] });
  const body = cards(page).locator('textarea');
  await body.fill('Sweep note');
  await pause(page, 900);
  await page.reload();
  await expect(body).toHaveValue('Sweep note');
  await button(cards(page), 'Open in full screen').click();
  const full = dialogs(page);
  await press(page, 'New note');
  await full.locator('[contenteditable=true]').click();
  await page.keyboard.type('Second note');
  await press(page, 'Previous note');
  await expect(full.getByText('Sweep note').first()).toBeVisible();
  await press(page, 'Next note');
  await press(page, 'Delete note');
  await press(page, 'Click again to confirm');
  await expect(full.getByText('Second note')).toHaveCount(0);
  await escape(page);
  await page.reload();
  await expect(body).toHaveValue('Sweep note');
});

test('expense: add, edit, reload, delete and undo', async ({ page }) => {
  const amount = () => dialogs(page).last().getByRole('spinbutton', { name: 'Amount' });
  await open(page, { widgets: ['expense'] });
  await button(cards(page), 'Add expense').click();
  await amount().fill('123');
  await press(page, 'Groceries');
  await press(page, 'Add expense');
  await expect(dialogs(page)).toHaveCount(0);
  await button(cards(page), 'Recent expenses').click();
  const view = dialogs(page).first();
  await view.getByText('Groceries').last().hover();
  await button(view, 'Edit expense').first().click();
  await amount().fill('456');
  await press(page, 'Save changes');
  await expect(view.getByText(/456/).first()).toBeVisible();
  await escape(page);
  await page.reload();
  await button(cards(page), 'Recent expenses').click();
  await view.getByText('Groceries').last().hover();
  await rowMenu(page, view, /^Remove/);
  await expect(page.getByText('Expense deleted.')).toBeVisible();
  await button(page, 'Undo').click();
  await expect(view.getByText(/456/).first()).toBeVisible();
});

test('subscription: add, edit, reload, pause and delete', async ({ page }) => {
  const nameField = () => dialogs(page).last().getByPlaceholder('Netflix, iCloud, gym…');
  await open(page, { widgets: ['subscriptions'] });
  await button(cards(page), 'Add subscription').click();
  await nameField().fill('Sweep gym');
  await press(page, 'Next: Cost');
  await dialogs(page).getByPlaceholder('0.00').fill('12');
  await press(page, 'Add subscription');
  await expect(dialogs(page)).toHaveCount(0);
  await page.reload();
  await button(cards(page), 'Open subscriptions').click();
  const view = dialogs(page).first();
  const item = (name) => view.getByText(name).first();
  await item('Sweep gym').hover();
  await button(view, 'Edit').first().click();
  await nameField().fill('Sweep pool');
  await press(page, 'Save changes');
  for (const action of ['Pause', 'Remove']) {
    await item('Sweep pool').hover();
    await rowMenu(page, view, action);
  }
  await expect(view.getByText('Sweep pool')).toHaveCount(0);
  await button(page, 'Undo').click();
  await expect(item('Sweep pool')).toBeVisible();
});

test('bookmark: add, edit, reload and delete', async ({ page }) => {
  await open(page, { widgets: ['bookmark'] });
  await button(cards(page), 'Add bookmark').click();
  await fill(page, 'Link', 'example.com/sweep');
  await fill(page, 'Name', 'Sweep link');
  await press(page, 'Add bookmark');
  await menu(page, 0, 'Settings');
  await fill(page, 'Name', 'Sweep link two');
  await press(page, 'Save changes');
  await page.reload();
  await expect(cards(page).getByRole('link', { name: 'Sweep link two' })).toBeVisible();
  await menu(page, 0, 'Remove widget');
  await confirm(page);
  await expect(cards(page)).toHaveCount(0);
});

test('pocket item: add, edit, reload, delete and undo', async ({ page }) => {
  await open(page, { widgets: ['pocket'] });
  await button(cards(page), 'Save to Pocket').click();
  await fill(page, 'Text or link', 'Sweep pocket line');
  await press(page, 'Save');
  await expect(dialogs(page)).toHaveCount(0);
  await page.reload();
  await button(cards(page), 'Open Pocket').click();
  const view = dialogs(page).first();
  const item = view.getByText('Sweep pocket line').first();
  await item.hover();
  await rowMenu(page, view, /Change type|Edit/);
  await page.keyboard.press('Escape');
  await item.hover();
  await rowMenu(page, view, 'Delete');
  await expect(page.getByText('Deleted.')).toBeVisible();
  await button(page, 'Undo').click();
  await expect(item).toBeVisible();
});

// ── Views ────────────────────────────────────────────────────────────────────
test('widget view with every widget, then dock buttons', async ({ page }) => {
  await open(page, { widgets: ALL });
  await expect(cards(page)).toHaveCount(ALL.length);
  for (const name of ['Search (Ctrl+K)', 'Arrange', 'Widget place', 'Settings']) {
    await button(page, name).click();
    await pause(page, 500);
    await page.keyboard.press('Escape');
    await expect(dialogs(page)).toHaveCount(0);
  }
  for (const mode of [/^Focus/, /^Note/]) {
    await page.getByRole('group', { name: 'Modes' }).getByRole('button', { name: mode }).click();
    await pause(page, 1000);
    await page.keyboard.press('Escape');
    await expect(cards(page).first()).toBeVisible();
  }
});

test('focus mode: open, press everything, leave', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Alt+Shift+F');
  await expect(button(page, 'Back to widgets')).toBeVisible();
  await pause(page, 800);
  await pressAll(page, page.locator('body'), /back to widgets|settings|fullscreen|^search$|connect|sign|get the extension|delete|remove/i);
  await button(page, 'Back to widgets').click();
  await expect(cards(page).first()).toBeVisible();
});

test('note view: write, format, switch notes, reload, leave', async ({ page }) => {
  await open(page, { settings: { defaultView: 'note' }, ready: '[aria-label="Back to widgets"]' });
  const title = page.getByRole('textbox', { name: 'Title' });
  await title.fill('Sweep title');
  await page.locator('[contenteditable=true]').click();
  await page.keyboard.type('Sweep body');
  for (const name of ['Format', 'Start focus timer']) {
    await button(page, name).click();
    await pause(page);
    await page.keyboard.press('Escape');
  }
  for (const name of ['New note', 'Previous note', 'Next note', 'Previous note']) await button(page, name).click();
  await pause(page, 900);
  await page.reload();
  await expect(title).toHaveValue('Sweep title');
  await button(page, 'Back to widgets').click();
  await expect(cards(page).first()).toBeVisible();
});

const BLOCKED = [{ domain: 'example.com', infinite: true }];
for (const ext of [false, true]) {
  const where = ext ? 'extension' : 'website';
  test(`popup page (${where})`, async ({ page }) => {
    await open(page, {
      ext, path: '/entries/popup.html', ready: '#popup-root > *',
      storage: { um_bookmarks: [{ name: 'Sweep', url: 'https://example.com' }], blocked_sites: BLOCKED },
    });
    await pause(page, 800);
    await pressAll(page, page.locator('#popup-root'), /connect|sign|manage|add profile|block this/i);
    await expect(page.locator('#popup-root')).not.toBeEmpty();
  });

  test(`blocked page (${where})`, async ({ page }) => {
    await open(page, {
      ext, path: '/entries/blocked.html?d=example.com', ready: '#blocked-root > *',
      storage: { blocked_sites: BLOCKED }, mirror: ext ? { blocked_sites: BLOCKED } : undefined,
    });
    await pause(page, 1500);
    // Only the extension blocks, so only there does the page name the block.
    if (ext) await expect(page.locator('#blocked-root')).not.toContainText('no longer blocked');
    else await expect(page.locator('#blocked-root')).not.toBeEmpty();
    await pressAll(page, page.locator('#blocked-root'), /unblock|back|dashboard|new tab|close/i);
  });
}

// ── Settings ─────────────────────────────────────────────────────────────────
const TABS = ['general', 'appearance', 'widgets', 'focusMode', 'blockedSites', 'notch', 'notifications', 'routines', 'flows', 'ai', 'profiles', 'accounts', 'about'];
const LOCKED = {
  blockedSites: 'Blocking needs the extension', notch: 'The notch needs the extension',
  notifications: 'Notifications need the extension', flows: 'Flows need the extension', ai: 'AI access needs the extension',
};
for (const ext of [false, true]) {
  for (const tab of TABS) {
    test(`settings ${tab} (${ext ? 'extension' : 'website'}): buttons, dialogs and toggles`, async ({ page }) => {
      await open(page, { ext });
      const panel = await openSettings(page, tab);
      await pause(page, 500);
      if (!ext && LOCKED[tab]) await expect(page.locator(`aside[aria-label="${LOCKED[tab]}"]`)).toBeVisible();
      await toggleAll(panel);
      await pressAll(page, panel);
      await toggleAll(panel);
      await escape(page);
    });
  }
}

test('settings: search finds a setting and opens it', async ({ page }) => {
  await open(page);
  await openSettings(page, 'general');
  await page.getByRole('combobox', { name: 'Search settings' }).fill('sound');
  await pause(page, 600);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(dialogs(page)).toHaveCount(1);
  await escape(page);
});

// ── Palette, widget place, tour, What's New ──────────────────────────────────
for (const command of ['Open Settings', 'Profiles', 'Widget place', 'Arrange widgets', 'Focus Mode', 'Note Mode', /^Theme/, 'Show the tour again']) {
  test(`command palette: ${command.source ?? command}`, async ({ page }) => {
    await open(page);
    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog', { name: 'Search' });
    await palette.getByRole('textbox').fill('= 12*4');
    await expect(palette.getByText('48').first()).toBeVisible();
    await palette.getByRole('textbox').fill('');
    await palette.getByRole('menuitem', { name: command }).click();
    await expect(palette).toHaveCount(0);
    await pause(page, 900);
    await page.keyboard.press('Escape');
    await expect(cards(page).first()).toBeVisible();
  });
}

test('widget place: search, add one, add all, remove all', async ({ page }) => {
  await open(page);
  await button(page, 'Widget place').click();
  const place = page.getByRole('dialog', { name: 'Widget place' });
  await place.getByRole('textbox', { name: 'Search widgets' }).or(place.getByRole('searchbox')).first().fill('clock');
  const clock = place.getByRole('group', { name: 'Number of Clock widgets' });
  await button(clock, 'Add').click();
  await expect(cards(page)).toHaveCount(2);
  await button(clock, 'Remove one').click();
  await button(place, 'Clear search').click();
  await button(place, 'Add all').click();
  const total = ALL.length - NOT_ON_WEB.length;
  await expect(cards(page)).toHaveCount(total);
  await button(place, 'Done').click();
  await page.reload();
  await expect(cards(page)).toHaveCount(total);
  await button(page, 'Widget place').click();
  await button(place, 'Remove all widgets').click();
  await button(place, 'Click again to confirm').click();
  await expect(cards(page)).toHaveCount(0);
  await escape(page);
});

test('quick tour: next, back, finish', async ({ page }) => {
  await open(page, { settings: { quickTourSeenVersion: null } });
  const tour = page.getByRole('dialog').filter({ has: page.locator('#qt2-title') });
  const next = tour.getByRole('button', { name: /^Next:/ });
  await next.click();
  await button(tour, 'Back').click();
  while (await next.count()) {
    await next.click();
    await pause(page);
  }
  await button(tour, 'Finish').click();
  await expect(tour).toHaveCount(0);
  await page.reload();
  await pause(page, 1500);
  await expect(tour).toHaveCount(0);
});

test('what is new card: shows once and dismisses', async ({ page }) => {
  await open(page, { settings: { whatsNewSeenVersion: null } });
  const note = page.getByRole('status').filter({ hasText: "What's new" });
  await button(note, 'Dismiss').click();
  await page.reload();
  await pause(page, 1800);
  await expect(note).toHaveCount(0);
});

// ── Routines and flows ───────────────────────────────────────────────────────
test('routines on the website: explain, create, edit, duplicate, delete', async ({ page }) => {
  await open(page);
  let panel = await openSettings(page, 'routines');
  await expect(panel.getByText('Here, routines run only while this page is open')).toBeVisible();
  await panel.getByRole('button', { name: /^Start the workday/ }).click();
  const editor = page.getByRole('dialog', { name: /New routine|Edit routine/ });
  const rows = () => panel.getByRole('listitem');
  await button(editor, 'Add routine').click();
  await expect(rows()).toHaveCount(1);
  await panel.getByRole('button', { name: /^Start the workday\./ }).click();
  for (const step of ['Then', 'Name']) await editor.getByRole('button', { name: new RegExp(`^(Next: )?${step}$`) }).last().click();
  await fill(page, 'Routine name', 'Sweep routine');
  await press(page, 'Save changes');
  await expect(panel.getByText('Sweep routine').first()).toBeVisible();
  await toggleAll(panel);
  await rowMenu(page, panel, 'Run now');
  await rowMenu(page, panel, 'Duplicate');
  await expect(rows()).toHaveCount(2);
  await page.reload();
  panel = await openSettings(page, 'routines');
  await expect(rows()).toHaveCount(2);
  for (const left of [1, 0]) {
    await rowMenu(page, panel, 'Delete');
    await confirm(page);
    await expect(rows()).toHaveCount(left);
  }
  await button(panel, 'New routine').click();
  await expect(editor).toBeVisible();
  await escape(page, 1);
});

test('flows: the website says why it needs the extension', async ({ page }) => {
  await open(page);
  const panel = await openSettings(page, 'flows');
  await expect(panel.getByText('They click and type on other sites. A website cannot do that.')).toBeVisible();
});

test('flows list in the extension', async ({ page }) => {
  await open(page, { ext: true });
  const panel = await openSettings(page, 'flows');
  await expect(panel.getByText('No flows yet')).toBeVisible();
  await button(panel, 'Record a flow').first().click();
  await expect(dialogs(page)).toHaveCount(2);
  await escape(page, 1);
});

// ── Looks and offline ────────────────────────────────────────────────────────
for (const [cardStyle, mode] of [['paper', 'light'], ['glass', 'dark'], ['retro', 'light'], ['solid', 'dark']]) {
  test(`widget view smoke: ${cardStyle} ${mode}`, async ({ page }) => {
    await open(page, { widgets: ALL, settings: { cardStyle, mode } });
    await expect(cards(page)).toHaveCount(ALL.length);
    for (let i = 0; i < ALL.length; i++) {
      await cards(page).nth(i).hover();
      await button(cards(page).nth(i), 'Widget options').click();
      await expect(page.getByRole('menu')).toBeVisible();
      await page.keyboard.press('Escape');
    }
    await openSettings(page, 'appearance');
    await escape(page);
    await button(page, 'Arrange').click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
  });
}

test('offline: still renders, says so at the top and throws nothing', async ({ page, context }) => {
  const widgets = ['clock', 'weather', 'stock', 'rss', 'notes', 'tasks', 'dailys'];
  await open(page, { widgets });
  // Lazy parts come from the dev server here, so load them while it can be reached.
  await openSettings(page, 'general');
  await escape(page);
  await context.setOffline(true);
  const sign = page.getByRole('button', { name: /^Offline\./ });
  await expect(sign).toBeVisible();
  expect((await sign.boundingBox()).y).toBeLessThan(150);
  await expect(cards(page)).toHaveCount(widgets.length);
  await cards(page).locator('textarea').fill('written offline');
  await openSettings(page, 'general');
  await escape(page);
  await sign.click();
  await pause(page, 1000);
  await context.setOffline(false);
  await expect(sign).toHaveCount(0);
});
