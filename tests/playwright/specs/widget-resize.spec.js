/**
 * Arrange-mode resizing: dragging a handle snaps to whole cells (4 cols x 5
 * rows at lg), shows a size chip while dragging, persists on release, and the
 * widget menu's Size submenu sets a size directly.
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

test('dragging the corner handle snaps to whole cells and persists', async ({ page }) => {
  await seed(page);
  await page.click('[data-arrange-toggle]');
  const card = page.locator('.react-grid-item[data-widget-type="clock"]');
  const box = await card.boundingBox();
  const handle = card.locator('.um-resize-handle--se');
  await expect(handle).toBeAttached();

  await page.mouse.move(box.x + box.width - 6, box.y + box.height - 6);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 150, box.y + box.height + 110, { steps: 8 });
  await expect(card.locator('.um-resize-chip')).toBeVisible();
  await page.mouse.up();
  await expect(card.locator('.um-resize-chip')).toHaveCount(0);

  const saved = await savedClock(page);
  expect(saved.w % 4).toBe(0);
  expect(saved.h % 5).toBe(0);
  expect(saved.w).toBeGreaterThan(8);
  expect(saved.h).toBeGreaterThan(10);
});

test('the widget menu Size submenu sets a size', async ({ page }) => {
  await seed(page);
  const card = page.locator('.react-grid-item[data-widget-type="clock"]');
  await card.hover();
  await card.getByRole('button', { name: 'Widget options' }).click();
  await page.getByRole('menuitem', { name: 'Size' }).hover();
  await page.getByRole('menuitemcheckbox', { name: '1 x 1' }).click();
  await expect.poll(async () => (await savedClock(page)).w).toBe(4);
  expect((await savedClock(page)).h).toBe(5);
});
