/**
 * Newer widgets (Expense, Tasks, Page Watcher, Subscriptions, Pocket): every
 * action button, setting and dropdown, with real assertions on what changed in
 * storage and on screen. Complements the per-widget specs.
 */
import { test, expect } from '@playwright/test';
import { asExtension } from '../asExtension.js';
import fs from 'node:fs';

test.use({ viewport: { width: 1440, height: 900 } });

const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

async function mount(page, type, extra = {}) {
  await page.addInitScript(({ type, extra }) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('app_mode', 'dark');
    localStorage.setItem('language', 'en');
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: [{ id: type, type }], widgetSettings: {} }, version: 0,
    }));
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { quickTourSeenVersion: '5.0.0' }, version: 0,
    }));
    Object.entries(extra).forEach(([k, v]) =>
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)));
  }, { type, extra });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  await page.waitForTimeout(500);
}

const card = (page) => page.locator('.react-grid-item').first();
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);

async function openSettings(page) {
  await card(page).hover();
  await page.locator('[aria-label="Widget options"]').first().click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
}

test.describe('Expense', () => {
  const now = Date.now();
  const seed = [
    { id: 'e1', amount: 100, currency: 'USD', category: 'food', note: 'Lunch', createdAt: now },
    { id: 'e2', amount: 40, currency: 'USD', category: 'transport', createdAt: now - 1000 },
  ];
  const extra = { expense_data_expense: seed, expense_migrated_expense: '1' };

  test('delete from the expanded list can be undone', async ({ page }) => {
    await mount(page, 'expense', extra);
    await expect(card(page)).toContainText('140');
    await card(page).getByLabel('Recent expenses').click();
    await page.getByLabel('More actions').first().click({ force: true });
    await page.getByRole('menuitem', { name: 'Remove' }).click();
    await expect(page.getByText('Expense deleted.')).toBeVisible();
    expect((await stored(page, 'expense_data_expense')).length).toBe(1);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => (await stored(page, 'expense_data_expense')).length).toBe(2);
  });

  test('add dialog takes an amount, a category and another day', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await mount(page, 'expense', extra);
    await card(page).getByRole('button', { name: 'Add expense' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add expense' });
    await expect(dialog.getByLabel('Amount')).toBeFocused();
    expect(await dialog.locator('.step-dialog__body').evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
    await page.keyboard.type('12.5');
    await dialog.getByRole('button', { name: 'Groceries' }).click();
    await dialog.getByRole('group', { name: 'Day' }).getByRole('button').first().focus();
    await page.keyboard.type('01022026'); // month, day, year
    await dialog.getByRole('button', { name: 'Add expense' }).click();
    await expect(dialog).toHaveCount(0);
    const list = await stored(page, 'expense_data_expense');
    expect(list.map((e) => e.amount)).toEqual([100, 40, 12.5]); // newest first
    expect(list[2]).toMatchObject({ category: 'groceries', currency: 'USD' });
    expect(await page.evaluate((at) => new Date(at).toDateString(), list[2].createdAt)).toBe('Fri Jan 02 2026');
  });

  test('budget is stored per period and drives the progress and Left figures', async ({ page }) => {
    await mount(page, 'expense', extra);
    await openSettings(page);
    await page.getByPlaceholder('No limit').fill('200');
    await page.locator('button:has-text("Month")').first().click();
    await expect(page.getByPlaceholder('No limit')).toHaveValue('');
    await page.locator('button:has-text("Week")').first().click();
    await expect(page.getByPlaceholder('No limit')).toHaveValue('200');
    await page.keyboard.press('Escape');
    await expect(card(page)).toContainText('70%');
    await expect(card(page)).toContainText('60');
  });

  test('currency dropdown filters by typing and applies to the card', async ({ page }) => {
    await mount(page, 'expense', extra);
    await openSettings(page);
    await page.getByRole('button', { name: 'Currency' }).click();
    await expect(page.getByPlaceholder('Search…')).toBeFocused();
    await page.keyboard.type('euro');
    await expect(page.getByRole('option')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(card(page)).toContainText('€');
  });

  test('CSV export, import, bad file and confirm-to-clear', async ({ page }) => {
    await mount(page, 'expense', extra);
    await openSettings(page);
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export CSV' }).click(),
    ]);
    const file = test.info().outputPath('expenses.csv');
    await dl.saveAs(file);
    expect(fs.readFileSync(file, 'utf8')).toContain('Date,Amount,Currency,Category,Note');

    await page.locator('input[type=file]').setInputFiles(file);
    await page.getByRole('dialog', { name: 'Replace expenses' }).getByRole('button', { name: 'Replace' }).click();
    await expect.poll(async () => (await stored(page, 'expense_data_expense')).length).toBe(2);

    const bad = test.info().outputPath('bad.csv');
    fs.writeFileSync(bad, 'foo,bar\n1,2');
    await page.locator('input[type=file]').setInputFiles(bad);
    await expect(page.getByText("The columns don't match. Download the example to see the order.")).toBeVisible();

    await page.getByRole('button', { name: 'Delete all expenses' }).click();
    expect((await stored(page, 'expense_data_expense')).length).toBe(2); // first click only arms
    await page.getByRole('button', { name: 'Click again to confirm' }).click();
    await expect.poll(async () => ((await stored(page, 'expense_data_expense')) ?? []).length).toBe(0);
  });
});

test.describe('Tasks', () => {
  const mk = (id, title, extra = {}) => ({
    id, title, completed: false, due: null, notes: null, listId: 'local',
    createdAt: Date.now(), updatedAt: Date.now(), ...extra,
  });

  test('toggle, inline edit and delete with undo', async ({ page }) => {
    await mount(page, 'tasks', { local_tasks: [mk('a', 'Pay rent'), mk('b', 'Call mum')] });
    await card(page).getByLabel('Mark as done').first().click();
    await expect.poll(async () => (await stored(page, 'local_tasks')).filter((t) => t.completed).length).toBe(1);

    await card(page).getByText('Call mum').dblclick();
    await expect(card(page).getByLabel('Edit task')).toBeFocused();
    await page.keyboard.press('ControlOrMeta+a'); // Ctrl+A is "start of line" on a Mac
    await page.keyboard.type('Call dad');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await stored(page, 'local_tasks')).map((t) => t.title)).toContain('Call dad');

    await card(page).getByLabel('Delete task').first().click({ force: true });
    await expect(page.getByText(/Deleted/)).toBeVisible();
    expect((await stored(page, 'local_tasks')).length).toBe(1);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => (await stored(page, 'local_tasks')).length).toBe(2);
  });

  test('add dialog stores note and due date', async ({ page }) => {
    await mount(page, 'tasks');
    await card(page).getByLabel('Add task').click();
    const dialog = page.getByRole('dialog', { name: 'New task' });
    await dialog.getByRole('textbox', { name: 'Task' }).fill('Buy milk');
    await dialog.getByRole('group', { name: 'Due date' }).getByRole('button').first().focus();
    await page.keyboard.type('01052031');
    await dialog.getByRole('textbox', { name: 'Note' }).fill('2 litres');
    await dialog.getByRole('button', { name: 'Add task', exact: true }).click();
    await expect.poll(async () => (await stored(page, 'local_tasks'))?.[0]).toMatchObject({ title: 'Buy milk', notes: '2 litres', due: '2031-01-05' });
  });
});

test.describe('Subscriptions', () => {
  const subs = [
    { id: 's1', presetId: 'netflix', name: 'Netflix', amount: 15.99, currency: 'USD', cycle: 'monthly', startDate: day(5), paused: false },
    { id: 's2', presetId: null, name: 'Gym', amount: 25, currency: 'USD', cycle: 'monthly', startDate: day(9), paused: false },
  ];
  const extra = { 'subscriptions:items': subs, 'subscriptions:meta': { schema: 1, prefs: { showMonthlyTotal: true } } };

  test('add dialog asks how often once and saves a new subscription', async ({ page }) => {
    await mount(page, 'subscriptions', extra);
    await card(page).getByLabel('Add subscription').click();
    await page.getByPlaceholder('Netflix, iCloud, gym…').fill('iCloud');
    await page.getByRole('button', { name: 'Next: Cost' }).click();
    await expect(page.getByText('How often', { exact: true })).toHaveCount(1);
    await page.getByPlaceholder('0.00').fill('2.99');
    await page.getByRole('radio', { name: 'Yearly' }).click();
    await page.getByRole('button', { name: 'Add subscription', exact: true }).last().click();
    await expect.poll(async () => (await stored(page, 'subscriptions:items')).find((s) => s.name === 'iCloud')?.cycle).toBe('yearly');
  });

  test('remove from the full page can be undone', async ({ page }) => {
    await mount(page, 'subscriptions', extra);
    await card(page).getByLabel('Open subscriptions').click();
    const row = page.getByRole('row', { name: /Netflix/ });
    await row.hover();
    await row.getByLabel('More actions').click();
    await page.getByRole('menuitem', { name: 'Remove' }).click();
    await expect(page.getByText(/^Removed /)).toBeVisible();
    expect((await stored(page, 'subscriptions:items')).length).toBe(1);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => (await stored(page, 'subscriptions:items')).length).toBe(2);
  });

  test('what the smallest size shows is kept, and its line says so', async ({ page }) => {
    await mount(page, 'subscriptions', extra);
    await openSettings(page);
    await expect(page.getByText('What the 1 by 1 card shows')).toBeVisible();
    await page.getByRole('radio', { name: 'Next bill' }).click();
    await expect.poll(async () => (await stored(page, 'subscriptions:meta')).prefs.showMonthlyTotal).toBe(false);
  });
});

test.describe('Page Watcher', () => {
  const now = Date.now();
  const mk = (i, o = {}) => ({
    id: `w${i}`, url: `https://example${i}.com/p`, title: `Site ${i}`, selector: '', regex: '',
    interval: 30, enabled: true, status: 'ok', lastCheckedAt: now - 60000, createdAt: now - i, ...o,
  });
  const items = Array.from({ length: 7 }, (_, i) => mk(i + 1));

  test('every watched page is listed, the changed one first', async ({ page }) => {
    const changed = [...items.slice(0, 6), mk(7, { value: '$449', prevValue: '$499', newChange: true, lastChangedAt: now })];
    await mount(page, 'watcher', { 'watcher:items': changed });
    const rows = card(page).getByRole('listitem');
    await expect(rows).toHaveCount(7);
    await expect(rows.first()).toContainText('Site 7');
    await expect(rows.first()).toContainText('$449');
    await expect(rows.first()).toContainText('was $499');
    await expect(rows.first()).toContainText('$50 less');
  });

  test('pause row action updates the store', async ({ page }) => {
    await mount(page, 'watcher', { 'watcher:items': items });
    const row = card(page).getByRole('listitem').first();
    await row.hover();
    await row.getByLabel('Pause checks').click();
    await expect.poll(async () => (await stored(page, 'watcher:items'))[0].enabled).toBe(false);
  });

  test('a part that can never be found blocks the next step with an inline message', async ({ page }) => {
    await page.addInitScript(asExtension);
    await mount(page, 'watcher');
    await card(page).getByLabel('Watch a page').first().click();
    await page.getByLabel('Page address').fill('example.com');
    await page.getByRole('button', { name: 'Next: What to watch' }).click();
    await page.getByRole('radio', { name: /One part of the page/ }).click();
    const next = page.getByRole('button', { name: 'Next: Check' });
    await expect(next).toBeDisabled();
    await page.getByRole('button', { name: 'Set it by hand' }).click();
    await page.getByLabel('CSS selector').fill('div[');
    await expect(page.getByText(/valid CSS selector/)).toBeVisible();
    await expect(next).toBeDisabled();
    await page.getByLabel('CSS selector').fill('.price');
    await expect(next).toBeEnabled();
  });

  test('Enter in the address goes on, and the last step saves the watch', async ({ page }) => {
    await page.addInitScript(asExtension);
    await mount(page, 'watcher');
    await card(page).getByLabel('Watch a page').first().click();
    await page.getByLabel('Page address').fill('example.com/item');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('radiogroup', { name: 'What to watch' })).toBeVisible();
    await page.getByRole('button', { name: 'Next: Check' }).click();
    await page.getByRole('button', { name: 'Watch this' }).click();
    await expect.poll(() => page.evaluate(async () => (
      (await window.chrome.storage.local.get('watcher:items'))['watcher:items']?.[0]?.url
    ))).toBe('https://example.com/item');
  });
});

test.describe('Pocket settings', () => {
  test('toggles persist, sample import works and clear needs a confirm', async ({ page }) => {
    await mount(page, 'pocket');
    await openSettings(page);
    const wrap = page.getByRole('switch', { name: 'Fold long code' });
    await wrap.click();
    await expect(wrap).toHaveAttribute('aria-checked', 'true');
    // Without folders there is no folder to choose.
    await expect(page.getByText('New saves go to')).toHaveCount(0);

    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download an example' }).click(),
    ]);
    const file = test.info().outputPath('pocket.json');
    await dl.saveAs(file);
    await page.locator('input[type=file]').setInputFiles(file);
    await expect(page.getByText('Added 3 saves')).toBeVisible();

    const bad = test.info().outputPath('bad.json');
    fs.writeFileSync(bad, 'nope');
    await page.locator('input[type=file]').setInputFiles(bad);
    await expect(page.getByText(/not from Pocket/)).toBeVisible();

    await page.getByRole('button', { name: 'Delete all saves' }).click();
    await page.getByRole('button', { name: 'Click again to confirm' }).click();
    // Nothing left to delete: the example is offered again.
    await expect(page.getByRole('button', { name: 'Download an example' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Delete all saves' })).toHaveCount(0);
  });
});
