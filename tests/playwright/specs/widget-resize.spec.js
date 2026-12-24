/**
 * Arrange-mode resizing: dragging a handle snaps to whole cells (4 cols x 5
 * rows at lg) and only ever lands on a size the widget allows, shows a size chip
 * while dragging, persists on release. The widget menu has no Size item.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

const seed = async (page, { w = 8, h = 10 } = {}) => {
  await page.addInitScript((size) => {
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
        { i: 'clock', x: 0, y: 0, ...size },
      ] }));
    }
  }, { w, h });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  await page.waitForTimeout(600);
};

const savedClock = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('widget_grid_layouts')).lg.find((l) => l.i === 'clock'));

test('every card is resizable while arranging; grips get stronger on hover; dragging lands on an allowed size', async ({ page }) => {
  await seed(page);
  await page.click('[data-arrange-toggle]');
  const card = page.locator('.react-grid-item[data-widget-type="clock"]');
  const handle = card.locator('.um-resize-handle--e');
  await expect(handle).toBeAttached();
  const gripOpacity = (axis) => card.locator(`.um-resize-handle--${axis}`)
    .evaluate((el) => Number(getComputedStyle(el, '::before').opacity));
  await page.mouse.move(700, 700);
  await expect.poll(() => gripOpacity('e')).toBeCloseTo(0.22);
  await expect.poll(() => gripOpacity('se')).toBe(0);
  await card.hover();
  await expect.poll(() => gripOpacity('e')).toBeCloseTo(0.5);
  await expect.poll(() => gripOpacity('se')).toBeCloseTo(0.5);
  await handle.hover();
  await expect.poll(() => gripOpacity('e')).toBe(1);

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

test('a corner changes both sides at once', async ({ page }) => {
  await seed(page);
  await page.click('[data-arrange-toggle]');
  const corner = await page.locator('.um-resize-handle--se').boundingBox();
  await page.mouse.move(corner.x + 12, corner.y + 12);
  await page.mouse.down();
  await page.mouse.move(corner.x - 130, corner.y - 80, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => { const { w, h } = await savedClock(page); return [w, h]; }).toEqual([4, 5]);
});

test('grips take half of an edge, are deep enough to grab and never meet, also on a 1x1', async ({ page }) => {
  await seed(page, { w: 4, h: 5 });
  await page.click('[data-arrange-toggle]');
  const card = await page.locator('.react-grid-item[data-widget-type="clock"]').boundingBox();
  const boxes = await page.locator('.um-resize-handle').evaluateAll((els) => els.map((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { axis: el.className.match(/--(\w+)/)[1], x, y, width, height };
  }));
  expect(boxes).toHaveLength(8);
  const of = (axis) => boxes.find((b) => b.axis === axis);
  expect(of('n').width / card.width).toBeCloseTo(0.5, 1);
  expect(of('e').height / card.height).toBeCloseTo(0.5, 1);
  for (const { width, height } of boxes) expect(Math.min(width, height)).toBeGreaterThanOrEqual(12);
  for (const a of boxes) {
    for (const b of boxes) {
      if (a === b) continue;
      const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
      expect(apart, `${a.axis} and ${b.axis}`).toBe(true);
    }
  }
});

test('the keyboard moves and resizes the card that has the focus', async ({ page }) => {
  await seed(page);
  await page.click('[data-arrange-toggle]');
  const card = page.getByRole('group', { name: /^Clock/ });
  const before = await card.boundingBox();
  await card.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => { const { x, y } = await savedClock(page); return [x, y]; }).toEqual([8, 5]);
  await expect(page.getByRole('status').filter({ hasText: 'Column 3, row 2' })).toBeAttached();
  // Three quick presses, and the card is where the saved layout says.
  await expect.poll(async () => Math.round(((await card.boundingBox()).x - before.x) / before.width)).toBe(1);
  const { w } = await savedClock(page);
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(card.locator('.um-resize-chip')).toBeVisible();
  await expect.poll(async () => (await savedClock(page)).w).toBeLessThan(w);
  await expect(card).toBeFocused();
  await expect(card.locator('.um-resize-chip')).toHaveCount(0);
});

test('Escape leaves arrange mode', async ({ page }) => {
  await seed(page);
  await page.click('[data-arrange-toggle]');
  await expect(page.locator('.widget-arranging')).toHaveCount(1);
  // The key listener attaches just after the button paints: a busy machine can
  // deliver the first press before it is there.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.locator('.widget-arranging')).toHaveCount(0, { timeout: 500 });
  }).toPass();
});
