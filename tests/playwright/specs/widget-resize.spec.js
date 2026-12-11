/**
 * Arrange-mode resizing: dragging a handle snaps to whole cells (4 cols x 5
 * rows at lg) and only ever lands on a size the widget allows, shows a size chip
 * while dragging, persists on release. The widget menu has no Size item.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

const seed = async (page) => {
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
    if (!sessionStorage.getItem('__seeded_layout')) {
      sessionStorage.setItem('__seeded_layout', '1');
      localStorage.setItem('widget_grid_layouts', JSON.stringify({ lg: [
        { i: 'clock', x: 0, y: 0, w: 8, h: 10 },
      ] }));
    }
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  await page.waitForTimeout(600);
};

const savedClock = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('widget_grid_layouts')).lg.find((l) => l.i === 'clock'));

test('dragging the corner handle lands on an allowed size and persists', async ({ page }) => {
  await seed(page);
  await page.click('[data-arrange-toggle]');
  const card = page.locator('.react-grid-item[data-widget-type="clock"]');
  const box = await card.boundingBox();
  await expect(card.locator('.um-resize-handle--se')).toBeAttached();

  await page.mouse.move(box.x + box.width - 4, box.y + box.height - 4);
  await page.mouse.down();
  // far past the biggest allowed size (3x2 for the clock)
  await page.mouse.move(box.x + box.width + 600, box.y + box.height + 600, { steps: 10 });
  await expect(card.locator('.um-resize-chip')).toBeVisible();
  await page.mouse.up();
  await expect(card.locator('.um-resize-chip')).toHaveCount(0);

  const saved = await savedClock(page);
  expect(saved.w).toBe(12);
  expect(saved.h).toBe(10);
});

test('the widget menu has no Size item', async ({ page }) => {
  await seed(page);
  const card = page.locator('.react-grid-item[data-widget-type="clock"]');
  await card.hover();
  await card.getByRole('button', { name: 'Widget options' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Size' })).toHaveCount(0);
});

test('moving a card drops it on a cell corner', async ({ page }) => {
  await seed(page);
  await page.click('[data-arrange-toggle]');
  const card = page.locator('.react-grid-item[data-widget-type="clock"]');
  const box = await card.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 173, box.y + box.height / 2 + 97, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const saved = await savedClock(page);
  expect(saved.x % 4).toBe(0);
  expect(saved.y % 5).toBe(0);
  expect(saved.x + saved.y).toBeGreaterThan(0);
});
