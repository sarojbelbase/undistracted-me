/**
 * Free placement ("canvas mode") + arrange mode.
 *
 * The grid has NO gravity (widgets stay where they are put) and widgets can
 * NEVER overlap: freeLayout.js resolves every layout pass, and the drag ghost
 * shows the nearest free landing spot. Arrange mode has no grab handle: the
 * whole card drags (cursor: move, 0.75 opacity) and the only action is remove.
 *
 * Overlap is asserted on RENDERED boxes, which is what the user sees.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

const SETTINGS = {
  state: { quickTourSeenVersion: '5.0.0', whatsNewSeenVersion: '4.1.0' },
  version: 0,
};

/** Seed widget instances (and optional saved lg layout) and wait for the grid. */
async function seed(page, instances, savedLayout) {
  await page.addInitScript(({ insts, saved }) => {
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('app_mode', 'dark');
    localStorage.setItem('language', 'en');
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: insts, widgetSettings: {} },
      version: 0,
    }));
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { quickTourSeenVersion: '5.0.0', whatsNewSeenVersion: '4.1.0' },
      version: 0,
    }));
    // Seed the layout only ONCE per session so the reload in the persistence
    // assertion does not overwrite the drag-saved layout with the seed.
    if (saved && !sessionStorage.getItem('__seeded_layout')) {
      sessionStorage.setItem('__seeded_layout', '1');
      localStorage.setItem('widget_grid_layouts', JSON.stringify({ lg: saved }));
    }
  }, { insts: instances, saved: savedLayout });

  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  await page.waitForTimeout(800);
}

/** Read the persisted lg layout. */
function readLayout(page) {
  return page.evaluate(() => {
    const layouts = JSON.parse(localStorage.getItem('widget_grid_layouts') || 'null');
    return layouts?.lg || [];
  });
}

/** Rendered boxes of every widget, keyed by widget type. */
async function boxes(page) {
  return page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('.react-grid-item [data-widget-type], [data-widget-type]')]
        .map((el) => {
          const r = el.getBoundingClientRect();
          return [el.getAttribute('data-widget-type'), { x: r.x, y: r.y, w: r.width, h: r.height }];
        }),
    ),
  );
}

const hit = (a, b) =>
  a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
const anyOverlap = (map) => {
  const list = Object.values(map);
  return list.some((a, i) => list.slice(i + 1).some((b) => hit(a, b)));
};

/** Enter arrange mode and drag a widget by its BODY (there is no handle) by (dx, dy) px. */
async function dragCard(page, type, dx, dy) {
  await page.click('[data-arrange-toggle]');
  const card = page.locator(`.react-grid-item[data-widget-type="${type}"]`);
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  expect(box).not.toBeNull();
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + dx, startY + dy, { steps: 25 });
  await page.mouse.up();
  await page.waitForTimeout(300);
}

test('no gravity: a floating widget stays where it was saved', async ({ page }) => {
  await seed(page, [{ id: 'clock', type: 'clock' }], [{ i: 'clock', x: 0, y: 20, w: 8, h: 8 }]);
  const clock = (await readLayout(page)).find((l) => l.i === 'clock');
  // Either never rewritten (still y=20) or rewritten to the same spot.
  if (clock) expect(clock.y).toBe(20);
  const b = (await boxes(page)).clock;
  expect(b.y).toBeGreaterThan(300); // rendered low on the canvas, not pulled to the top
});

test('overlapping saved layouts render without overlap', async ({ page }) => {
  await seed(
    page,
    [{ id: 'clock', type: 'clock' }, { id: 'countdown', type: 'countdown' }],
    [
      { i: 'clock', x: 0, y: 0, w: 8, h: 8 },
      { i: 'countdown', x: 2, y: 2, w: 8, h: 8 },
    ],
  );
  expect(anyOverlap(await boxes(page))).toBe(false);
});

test('a widget added later lands on screen, not on top of or below the rest', async ({ page }) => {
  await seed(
    page,
    [{ id: 'clock', type: 'clock' }, { id: 'countdown', type: 'countdown' }],
    [{ i: 'clock', x: 0, y: 0, w: 8, h: 8 }], // countdown has no saved geometry
  );
  const map = await boxes(page);
  expect(anyOverlap(map)).toBe(false);
  expect(map.countdown.y + map.countdown.h).toBeLessThanOrEqual(900); // inside the viewport
});

test('dropping a card on another snaps to a free spot and persists across reload', async ({ page }) => {
  await seed(
    page,
    [{ id: 'clock', type: 'clock' }, { id: 'countdown', type: 'countdown' }],
    [
      { i: 'clock', x: 0, y: 0, w: 8, h: 8 },
      { i: 'countdown', x: 20, y: 0, w: 8, h: 8 },
    ],
  );
  const before = await boxes(page);
  // Drop the clock right on top of the countdown.
  await dragCard(page, 'clock', before.countdown.x - before.clock.x, 0);
  expect(anyOverlap(await boxes(page))).toBe(false);

  const saved = await readLayout(page);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  await page.waitForTimeout(800);
  const after = await readLayout(page);
  expect(after.find((l) => l.i === 'clock')).toMatchObject({
    x: saved.find((l) => l.i === 'clock').x,
    y: saved.find((l) => l.i === 'clock').y,
  });
  expect(anyOverlap(await boxes(page))).toBe(false);
});

test('arrange mode: no grab handle, move cursor, no remove button and the card content fades', async ({ page }) => {
  await seed(page, [{ id: 'clock', type: 'clock' }, { id: 'countdown', type: 'countdown' }]);
  await page.click('[data-arrange-toggle]');

  await expect(page.locator('.widget-drag-handle')).toHaveCount(0);
  const card = page.locator('.react-grid-item').first();
  await expect(card).toHaveCSS('cursor', 'move');
  await expect(card.locator('[data-size-tier] > :first-child > *').first()).toHaveCSS('opacity', '0.6');
  await card.hover();
  await expect(card.getByRole('button', { name: /remove|options/i })).toHaveCount(0);

  // Clicking the empty canvas leaves arrange mode.
  await page.mouse.click(720, 880);
  await expect(page.locator('.widget-arranging')).toHaveCount(0);
});

// Opacity or a filter around a glass card makes its glass blur that box instead
// of the page: the card turns flat and the background shows sharp through it.
test('glass stays glass while arranging, dragging and resizing', async ({ page }) => {
  await seed(page, [{ id: 'clock', type: 'clock' }, { id: 'countdown', type: 'countdown' }]);
  const flat = () => page.evaluate(() => [...document.querySelectorAll('[data-size-tier] > :first-child')].flatMap((glass) => {
    const bad = [];
    for (let el = glass.parentElement; el; el = el.parentElement) {
      const { opacity, filter } = getComputedStyle(el);
      if (opacity !== '1' || filter !== 'none') bad.push(`${el.className} ${opacity} ${filter}`);
    }
    return bad;
  }));
  await page.click('[data-arrange-toggle]');
  expect(await flat()).toEqual([]);
  const card = page.locator('.react-grid-item[data-widget-type="clock"]');
  const box = await card.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 120, { steps: 5 });
  await expect(page.locator('.react-draggable-dragging')).toHaveCount(1);
  expect(await flat()).toEqual([]);
  await page.mouse.up();

  const grip = await card.locator('.um-resize-handle--se').boundingBox();
  await page.mouse.move(grip.x + 12, grip.y + 12);
  await page.mouse.down();
  await page.mouse.move(grip.x + 60, grip.y + 60, { steps: 5 });
  await expect(page.locator('.react-grid-item.resizing')).toHaveCount(1);
  expect(await flat()).toEqual([]);
  await page.mouse.up();
});
