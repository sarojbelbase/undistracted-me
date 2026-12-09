/**
 * Subscriptions widget end-to-end tests.
 *
 * Covers the pocket-size card face, the add dialog, the expanded manage view
 * and the settings manage list. Data flows through the global
 * subscriptionsStore, which falls back to localStorage in the plain-browser
 * harness (keys "subscriptions:items" / "subscriptions:meta").
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

/** A future date as YYYY-MM-DD (the renewal stays "upcoming"). */
function futureDate(days = 5) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function seedSubs(items = []) {
  return {
    'subscriptions:items': items,
    'subscriptions:meta': { schema: 1, prefs: { showMonthlyTotal: true } },
  };
}

async function mountWidget(page, extraStorage = {}) {
  await page.addInitScript(({ extra }) => {
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('app_mode', 'dark');
    localStorage.setItem('language', 'en');
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: [{ id: 'subscriptions', type: 'subscriptions' }], widgetSettings: {} },
      version: 0,
    }));
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { quickTourSeenVersion: '5.0.0' },
      version: 0,
    }));
    Object.entries(extra).forEach(([k, v]) =>
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)),
    );
  }, { extra: extraStorage });

  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  await page.waitForTimeout(500);
}

const widget = (page) => page.locator('.react-grid-item').first();

const baseSubs = [
  { id: 's1', presetId: 'netflix', name: 'Netflix', amount: 15.99, currency: 'USD', cycle: 'monthly', startDate: futureDate(), paused: false },
  { id: 's2', presetId: null, name: 'Gym', amount: 25, currency: 'USD', cycle: 'monthly', startDate: futureDate(9), paused: false },
];

test.describe('Subscriptions widget', () => {
  test('renders a short empty state; the header plus is the add action', async ({ page }) => {
    await mountWidget(page, seedSubs([]));

    await expect(widget(page).getByText('Subscriptions', { exact: true })).toBeVisible();
    await expect(widget(page).getByText('No subscriptions yet')).toBeVisible();
    await expect(widget(page).getByLabel('Add subscription')).toBeVisible();
  });

  test('lists subscriptions with row text and a monthly total', async ({ page }) => {
    await mountWidget(page, seedSubs(baseSubs));

    await expect(widget(page).getByText('Netflix', { exact: true })).toBeVisible();
    await expect(widget(page).getByText('Gym', { exact: true })).toBeVisible();
    // Each row reads "name / amount per cycle", and the footer sums the active
    // monthly equivalents: 15.99 + 25 = 40.99 (USD).
    await expect(widget(page).getByText('$15.99/mo', { exact: true })).toBeVisible();
    await expect(widget(page).getByText('$25/mo', { exact: true })).toBeVisible();
    await expect(widget(page).getByText('$40.99/mo', { exact: true })).toBeVisible();
  });

  test('+N more opens the expanded view beyond the three face rows', async ({ page }) => {
    const many = [
      ...baseSubs,
      { id: 's3', presetId: null, name: 'Figma', amount: 12, currency: 'USD', cycle: 'monthly', startDate: futureDate(12), paused: false },
      { id: 's4', presetId: null, name: 'Notion', amount: 8, currency: 'USD', cycle: 'monthly', startDate: futureDate(15), paused: false },
      { id: 's5', presetId: null, name: 'iCloud', amount: 0.99, currency: 'USD', cycle: 'monthly', startDate: futureDate(20), paused: false },
    ];
    await mountWidget(page, seedSubs(many));

    // The face shows at most three rows and a "+2 more" footer button.
    await expect(widget(page).locator('.sub-row')).toHaveCount(3);
    const more = widget(page).getByRole('button', { name: '+2 more' });
    await expect(more).toBeVisible();
    await expect(widget(page).getByText('Notion', { exact: true })).toHaveCount(0);

    await more.click();

    const shell = page.getByRole('dialog', { name: 'Subscriptions' });
    await expect(shell).toBeVisible();
    await expect(shell.getByText('Notion', { exact: true })).toBeVisible();
    await expect(shell.getByText('iCloud', { exact: true })).toBeVisible();
  });

  test('adds a subscription through the Add dialog', async ({ page }) => {
    await mountWidget(page, seedSubs([]));

    // Header icon button (aria-label), distinct from the empty-state text button.
    await widget(page).getByLabel('Add subscription').click();
    const dialog = page.getByRole('dialog', { name: 'Add subscription' });
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Name').fill('iCloud');
    await dialog.getByLabel('Price').fill('0.99');
    await dialog.getByRole('button', { name: 'Add subscription', exact: true }).click();

    await expect(widget(page).getByText('iCloud', { exact: true })).toBeVisible();
  });

  test('opens the expanded view and searches', async ({ page }) => {
    await mountWidget(page, seedSubs(baseSubs));

    await widget(page).getByRole('button', { name: 'Open Subscriptions' }).click();
    const shell = page.getByRole('dialog', { name: 'Subscriptions' });
    await expect(shell).toBeVisible();
    await expect(shell.getByText('Netflix', { exact: true })).toBeVisible();

    await shell.getByPlaceholder('Search subscriptions').fill('gym');
    await expect(shell.getByText('Netflix', { exact: true })).toHaveCount(0);
    await expect(shell.getByText('Gym', { exact: true })).toBeVisible();
  });

  test('deletes a subscription from the settings manage list', async ({ page }) => {
    await mountWidget(page, seedSubs(baseSubs));

    await widget(page).hover();
    await page.locator('[aria-label="Widget options"]').click();
    await page.getByRole('menuitem', { name: 'Settings' }).click();

    const dialog = page.getByRole('dialog', { name: 'Subscriptions' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Netflix', { exact: true })).toBeVisible();

    await dialog.getByText('Netflix', { exact: true }).hover();
    const netflixRow = dialog.getByText('Netflix', { exact: true }).locator('xpath=ancestor::div[contains(@class,"um-list-row")]');
    await netflixRow.getByRole('button', { name: 'More actions' }).click();
    // ActionMenu portals to document.body, so scope to the page, not the dialog.
    await page.getByRole('menuitem', { name: 'Remove' }).click();

    await expect(dialog.getByText('Netflix', { exact: true })).toHaveCount(0);
  });
});
