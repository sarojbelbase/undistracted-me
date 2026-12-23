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

test('every card is resizable while arranging; edge bars show on hover; dragging lands on an allowed size', async ({ page }) => {
  await seed(page);
  await page.click('[data-arrange-toggle]');
  const card = page.locator('.react-grid-item[data-widget-type="clock"]');
  const handle = card.locator('.um-resize-handle--e');
  await expect(handle).toBeAttached();
  // bars are invisible until the card is hovered
  const barOpacity = () => handle.evaluate((el) => getComputedStyle(el, '::before').opacity);
  await page.mouse.move(2, 2);
  expect(Number(await barOpacity())).toBe(0);
  await card.hover();
  await expect.poll(async () => Number(await barOpacity())).toBeGreaterThan(0.3);

  const hb = await handle.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x - 160, hb.y + hb.height / 2, { steps: 10 });
  await expect(card.locator('.um-resize-chip')).toBeVisible();
  await page.mouse.up();
  await expect(card.locator('.um-resize-chip')).toHaveCount(0);

  const saved = await savedClock(page);
  expect(saved.w).toBeLessThan(8);
  expect(saved.w % 4).toBe(0);
});

test('Escape leaves arrange mode', async ({ page }) => {
  await seed(page);
  await page.click('[data-arrange-toggle]');
  const card = page.locator('.react-grid-item[data-widget-type="clock"]');
  await expect(card.getByRole('button', { name: 'Remove Clock' })).toBeVisible();
  // The key listener attaches just after the button paints: a busy machine can
  // deliver the first press before it is there.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(card.getByRole('button', { name: 'Remove Clock' })).toHaveCount(0, { timeout: 500 });
  }).toPass();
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
