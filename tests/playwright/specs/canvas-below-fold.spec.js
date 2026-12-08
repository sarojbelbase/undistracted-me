/**
 * The canvas grows with you: a widget can be placed below the first screen.
 *
 * Previously the drag was clamped to the rows that fit in the window, so a card
 * could never be moved (or saved) below the fold and the canvas never gained
 * scroll room. Now the limit is one screen below the lowest widget, arrange mode
 * shows that empty runway, and dragging near the top or bottom edge auto-scrolls.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

async function seed(page, instances, savedLayout) {
  await page.addInitScript(({ insts, saved }) => {
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('language', 'en');
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: insts, widgetSettings: {} },
      version: 0,
    }));
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { quickTourSeenVersion: '5.3.0', whatsNewSeenVersion: '5.3.0' },
      version: 0,
    }));
    if (saved && !sessionStorage.getItem('__seeded_layout')) {
      sessionStorage.setItem('__seeded_layout', '1');
      localStorage.setItem('widget_grid_layouts', JSON.stringify({ lg: saved }));
    }
  }, { insts: instances, saved: savedLayout });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  await page.waitForTimeout(800);
}

/** The scrolling canvas wrapper (CanvasView): the first overflow-y:scroll ancestor of the grid. */
const scrollInfo = (page) =>
  page.evaluate(() => {
    let el = document.querySelector('.react-grid-item')?.parentElement;
    while (el && getComputedStyle(el).overflowY !== 'scroll') el = el.parentElement;
    return el ? { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, scrollTop: el.scrollTop } : null;
  });

const savedClock = (page) =>
  page.evaluate(() =>
    (JSON.parse(localStorage.getItem('widget_grid_layouts') || '{}').lg || []).find((l) => l.i === 'clock'),
  );

const INSTANCES = [{ id: 'clock', type: 'clock' }, { id: 'countdown', type: 'countdown' }];
const LAYOUT = [
  { i: 'clock', x: 2, y: 0, w: 8, h: 8 },
  { i: 'countdown', x: 20, y: 0, w: 7, h: 8 },
];

test('arrange mode shows empty runway below the widgets; leaving it removes it', async ({ page }) => {
  await seed(page, INSTANCES, LAYOUT);
  const idle = await scrollInfo(page);
  expect(idle.scrollHeight).toBe(idle.clientHeight); // no phantom scroll normally

  await page.click('[data-arrange-toggle]');
  await page.waitForTimeout(300);
  const arranging = await scrollInfo(page);
  expect(arranging.scrollHeight).toBeGreaterThan(arranging.clientHeight);

  await page.click('[data-arrange-toggle]');
  await page.waitForTimeout(300);
  const after = await scrollInfo(page);
  expect(after.scrollHeight).toBe(after.clientHeight);
});

test('a widget saved far below the fold is kept, not clamped back on screen', async ({ page }) => {
  await seed(page, INSTANCES, [
    { i: 'clock', x: 2, y: 60, w: 8, h: 8 },
    { i: 'countdown', x: 20, y: 0, w: 7, h: 8 },
  ]);
  const info = await scrollInfo(page);
  expect(info.scrollHeight).toBeGreaterThan(info.clientHeight); // the canvas is tall enough to reach it
  const top = await page.evaluate(() => {
    const r = document.querySelector('[data-widget-type="clock"]').getBoundingClientRect();
    return r.top + (document.querySelector('[data-widget-type="clock"]').closest('div[style*="overflow"]')?.scrollTop ?? 0);
  });
  expect(top).toBeGreaterThan(900);
});

test('dragging to the bottom edge scrolls the canvas and drops the widget below the first screen', async ({ page }) => {
  await seed(page, INSTANCES, LAYOUT);
  await page.click('[data-arrange-toggle]');
  const card = page.locator('.react-grid-item[data-widget-type="clock"]');
  const box = await card.boundingBox();
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, 880, { steps: 40 });
  await page.mouse.move(x, 889, { steps: 4 });
  await page.waitForTimeout(1500); // hold at the edge: the canvas auto-scrolls
  await page.mouse.up();
  await page.waitForTimeout(500);

  const info = await scrollInfo(page);
  expect(info.scrollTop).toBeGreaterThan(0);
  const clock = await savedClock(page);
  // 36 is the number of rows that fit a 900px window; the old clamp stopped at 28.
  expect(clock.y).toBeGreaterThan(28);

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  await page.waitForTimeout(600);
  expect((await savedClock(page)).y).toBe(clock.y);
});
