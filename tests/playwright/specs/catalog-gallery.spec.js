/**
 * Widgets dialog: the gallery composition (a category rail, preview cards, a
 * pinned action bar) and that adding from it puts a widget on the canvas.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('language', 'en');
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: {} },
      version: 0,
    }));
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { quickTourSeenVersion: '5.3.0', whatsNewSeenVersion: '5.3.0' },
      version: 0,
    }));
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  await page.getByRole('button', { name: 'Widget place', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Widget place' })).toBeVisible();
});

test('shows previews in sections, four across, with the action bar pinned', async ({ page }) => {
  const dialog = page.getByRole('dialog', { name: 'Widget place' });
  await expect(dialog.locator('.wc-card').first()).toBeVisible();
  await expect(dialog.locator('.wc-card .wcp').first()).toBeVisible();

  // the first group ("Time & date", four widgets) fits on a single row
  const tops = await dialog.locator('.wc-section').first().locator('.wc-card')
    .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);

  await expect(dialog.getByRole('button', { name: 'Done' })).toBeVisible();
  await dialog.locator('.pocket-expanded__body').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await expect(dialog.getByRole('button', { name: 'Done' })).toBeVisible(); // still pinned after scrolling
});

test('a category in the rail narrows the gallery, and the dialog stays inside the viewport', async ({ page }) => {
  const dialog = page.getByRole('dialog', { name: 'Widget place' });
  await dialog.getByRole('navigation', { name: 'Widget categories' }).getByRole('button', { name: /Money/ }).click();
  await expect(dialog.locator('.wc-card')).toHaveCount(3);
  await expect(dialog.getByRole('heading', { name: 'Money' })).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(1440);
  expect(box.y + box.height).toBeLessThanOrEqual(900);
});

test('search finds a widget across groups', async ({ page }) => {
  const dialog = page.getByRole('dialog', { name: 'Widget place' });
  await dialog.getByPlaceholder('Search widgets').fill('news');
  await expect(dialog.locator('.wc-card')).toHaveCount(1);
  await expect(dialog.locator('.wc-card').first()).toContainText('News');
});

test('adding a widget from a card puts it on the canvas', async ({ page }) => {
  const dialog = page.getByRole('dialog', { name: 'Widget place' });
  await dialog.getByRole('navigation', { name: 'Widget categories' }).getByRole('button', { name: /Money/ }).click();
  await dialog.locator('.wc-row').filter({ hasText: 'Expenses' }).getByRole('button', { name: /^Add/ }).click();
  await expect(dialog.locator('.wc-row').filter({ hasText: 'Expenses' }).getByRole('group', { name: /Number of/ })).toContainText('1');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('dialog', { name: 'Widget place' })).not.toBeAttached();
  await expect(page.locator('.react-grid-item[data-widget-type="expense"]')).toBeVisible();
});
