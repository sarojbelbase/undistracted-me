/**
 * Stock widget holdings end-to-end tests.
 *
 * Covers:
 *  1. The widget renders its seeded symbol and the expand button opens the
 *     "Stock holdings" expanded view.
 *  2. The "Add holding" dialog collects date/units/price and the buy lot lands
 *     in the expanded lots table after Save.
 *  3. Adding a second lot for the same symbol shows both lots.
 *
 * Out of scope (by design): live LTP, WACC and P&L all depend on a network
 * round-trip to the NEPSE/intl chart APIs, which is unreliable in the plain
 * browser harness. Only the holdings UI wiring is asserted here.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Base localStorage seeds for a clean dark-mode canvas with a Stock widget. */
function baseStorage(extra = {}) {
  return {
    showWidgets: 'true',
    app_mode: 'dark',
    language: 'en',
    undistracted_settings: { state: { quickTourSeenVersion: '5.0.0' }, version: 0 },
    widget_instances: {
      state: { instances: [{ id: 'stock', type: 'stock' }], widgetSettings: {} },
      version: 0,
    },
    ...extra,
  };
}

/**
 * Load the canvas. Uses `domcontentloaded` (not `networkidle`) so the page does
 * not stall on the Stock widget's chart fetch, which can hang for up to the
 * fetch timeout against the merolagani.com dev proxy.
 */
async function loadWith(page, storage = {}) {
  await page.addInitScript((entries) => {
    for (const [k, v] of Object.entries(entries)) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }, storage);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
}

/** A single seeded NEPSE buy lot, used by both "add a lot" tests. */
const seededHoldings = {
  NEPSE: { lots: [{ date: '2026-01-10', units: 5, price: 46000 }] },
};

/** Open the expanded holdings view and return its dialog locator. */
async function openExpanded(page) {
  await page.getByRole('button', { name: 'Open holdings' }).click();
  const expanded = page.getByRole('dialog', { name: 'Stock holdings' });
  await expect(expanded).toBeVisible();
  return expanded;
}

/** Open the Add holding dialog, fill it and submit. */
async function addHolding(page, expanded, { date, units, price }) {
  await expanded.getByRole('button', { name: 'Add holding' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add holding for NEPSE' });
  await expect(dialog).toBeVisible();
  // The shared date picker takes typed digits and auto-advances focus through
  // MM, DD, YYYY, so one run of keys fills the whole date.
  const [y, m, d] = date.split('-');
  await dialog.getByRole('group', { name: 'Date' }).getByRole('button').first().focus();
  await page.keyboard.type(`${m}${d}${y}`);
  await dialog.getByLabel('Units').fill(units);
  await dialog.getByLabel('Price per unit').fill(price);
  await dialog.getByRole('button', { name: 'Add holding' }).click();
  await expect(dialog).toHaveCount(0);
}

// ─────────────────────────────────────────────────────────────────────────────

test.describe('Stock widget holdings', () => {
  test('renders the seeded symbol and expands to the holdings view', async ({ page }) => {
    await loadWith(page, baseStorage({
      widgetSettings_stock: { symbols: ['NEPSE'], holdings: {} },
    }));

    await expect(page.getByText('NEPSE', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Open holdings' }).click();
    await expect(page.getByRole('dialog', { name: 'Stock holdings' })).toBeVisible();
  });

  test('Add holding dialog accepts date, units and price, and the lot appears', async ({ page }) => {
    await loadWith(page, baseStorage({
      widgetSettings_stock: { symbols: ['NEPSE'], holdings: seededHoldings },
    }));

    const expanded = await openExpanded(page);
    await expect(page.locator('.stk-exp__lot-row')).toHaveCount(1);

    await addHolding(page, expanded, { date: '2026-01-20', units: '10', price: '47000' });

    await expect(page.locator('.stk-exp__lot-row')).toHaveCount(2);
    await expect(page.getByText('2026-01-20')).toBeVisible();
  });

  test('adding a second lot for the same symbol shows both lots', async ({ page }) => {
    await loadWith(page, baseStorage({
      widgetSettings_stock: { symbols: ['NEPSE'], holdings: seededHoldings },
    }));

    const expanded = await openExpanded(page);

    await addHolding(page, expanded, { date: '2026-01-20', units: '10', price: '47000' });
    await addHolding(page, expanded, { date: '2026-02-05', units: '3', price: '45000' });

    await expect(page.locator('.stk-exp__lot-row')).toHaveCount(3);
    await expect(page.getByText('2026-01-20')).toBeVisible();
    await expect(page.getByText('2026-02-05')).toBeVisible();
  });

  test('a lot can be edited and removed', async ({ page }) => {
    await loadWith(page, baseStorage({
      widgetSettings_stock: { symbols: ['NEPSE'], holdings: seededHoldings },
    }));

    await openExpanded(page);
    const row = page.locator('.stk-exp__lot-row').first();

    // Edit: the dialog opens prefilled; saving updates the row in place.
    await row.hover();
    await row.getByRole('button', { name: 'Edit holding' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit holding for NEPSE' });
    await expect(dialog.getByLabel('Units')).toHaveValue('5');
    await dialog.getByLabel('Units').fill('25');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row).toContainText('25');

    // Remove: two clicks (menu item, then the inline confirm).
    await row.hover();
    await row.getByRole('button', { name: 'More actions' }).click();
    const remove = page.getByRole('menuitem');
    await remove.click();
    await remove.click();
    await expect(page.locator('.stk-exp__lot-row')).toHaveCount(0);
  });
});
