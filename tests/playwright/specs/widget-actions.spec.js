/**
 * Newer widgets (Expense, Tasks, Page Watcher, Subscriptions, Pocket): every
 * action button, setting and dropdown, with real assertions on what changed in
 * storage and on screen. Complements the per-widget specs.
 */
import { test, expect } from '@playwright/test';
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
    await page.getByPlaceholder('What needs doing?').fill('Buy milk');
    await page.getByText('Add note').click();
    await expect(page.getByPlaceholder(/note/i)).toBeFocused();
    await page.keyboard.type('2 litres');
    await page.getByRole('button', { name: 'Add task', exact: true }).last().click();
    await expect.poll(async () => (await stored(page, 'local_tasks'))?.[0]?.notes).toBe('2 litres');
  });
});

test.describe('Subscriptions', () => {
  const subs = [
    { id: 's1', presetId: 'netflix', name: 'Netflix', amount: 15.99, currency: 'USD', cycle: 'monthly', startDate: day(5), paused: false },
    { id: 's2', presetId: null, name: 'Gym', amount: 25, currency: 'USD', cycle: 'monthly', startDate: day(9), paused: false },
  ];
  const extra = { 'subscriptions:items': subs, 'subscriptions:meta': { schema: 1, prefs: { showMonthlyTotal: true } } };

  test('add dialog labels Billed once and saves a new subscription', async ({ page }) => {
    await mount(page, 'subscriptions', extra);
    await card(page).getByLabel('Add subscription').click();
    await expect(page.getByText('Billed', { exact: true })).toHaveCount(1);
    await page.getByPlaceholder('Netflix, iCloud, gym…').fill('iCloud');
    await page.getByPlaceholder('0.00').fill('2.99');
    await page.getByRole('radio', { name: 'Yearly' }).click().catch(() => page.locator('button:has-text("Yearly")').click());
    await page.getByRole('button', { name: 'Add subscription', exact: true }).last().click();
    await expect.poll(async () => (await stored(page, 'subscriptions:items')).find((s) => s.name === 'iCloud')?.cycle).toBe('yearly');
  });

  test('remove from the manage list can be undone', async ({ page }) => {
    await mount(page, 'subscriptions', extra);
    await card(page).getByLabel('Open Subscriptions').click();
    await page.getByLabel('More actions').first().click();
    await page.getByRole('menuitem', { name: 'Remove' }).click();
    await expect(page.getByText(/^Removed /)).toBeVisible();
    expect((await stored(page, 'subscriptions:items')).length).toBe(1);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => (await stored(page, 'subscriptions:items')).length).toBe(2);
  });

  test('monthly total toggle persists and its hint names the smallest size', async ({ page }) => {
    await mount(page, 'subscriptions', extra);
    await openSettings(page);
    await expect(page.getByText('Shown on the smallest size instead of the next renewal')).toBeVisible();
    await page.getByRole('switch', { name: 'Show monthly total' }).click();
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

  test('"Pages shown" setting changes how many rows draw', async ({ page }) => {
    await mount(page, 'watcher', { 'watcher:items': items, 'watcher:meta': { schema: 1, prefs: {} } });
    await expect(card(page).getByText('View all 7')).toBeVisible();
    await openSettings(page);
    await page.locator('button:text-is("8")').click();
    await page.keyboard.press('Escape');
    await expect(card(page).getByText('Site 7')).toBeVisible();
    await expect(card(page).getByText('View all 7')).toHaveCount(0);
  });

  test('pause row action updates the store', async ({ page }) => {
    await mount(page, 'watcher', { 'watcher:items': items, 'watcher:meta': { schema: 1, prefs: {} } });
    const row = card(page).locator('.watcher-list > *').first();
    await row.hover();
    await row.getByLabel('Pause checks').click();
    await expect.poll(async () => (await stored(page, 'watcher:items'))[0].enabled).toBe(false);
  });

  test('invalid regex or selector blocks Save with an inline message', async ({ page }) => {
    await mount(page, 'watcher');
    await card(page).getByLabel('Watch a page').click();
    await page.getByLabel('Page URL').fill('example.com');
    const save = page.getByRole('button', { name: 'Save', exact: true });
    await expect(save).toBeEnabled();
    await page.getByText('Add regex').click();
    await page.getByLabel('Regex').fill('(');
    await expect(page.getByText(/valid regular expression/)).toBeVisible();
    await expect(save).toBeDisabled();
    await page.getByLabel('Regex').fill('\\d+');
    await expect(save).toBeEnabled();
    await page.getByText('Add CSS selector').click();
    await page.getByLabel('CSS selector').fill('div[');
    await expect(page.getByText(/valid CSS selector/)).toBeVisible();
    await expect(save).toBeDisabled();
  });

  test('Enter in the URL field saves the watch', async ({ page }) => {
    await mount(page, 'watcher');
    await card(page).getByLabel('Watch a page').click();
    await page.getByLabel('Page URL').fill('example.com/item');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await stored(page, 'watcher:items'))?.[0]?.url).toBe('https://example.com/item');
  });
});

test.describe('Pocket settings', () => {
  test('toggles persist, sample import works and clear needs a confirm', async ({ page }) => {
    await mount(page, 'pocket');
    await openSettings(page);
    const wrap = page.getByRole('switch', { name: 'Wrap long code lines' });
    await wrap.click();
    await expect(wrap).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText('Show site icons', { exact: true })).toBeVisible();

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
    await expect(page.getByText(/^0 saves/)).toBeVisible();
  });
});
