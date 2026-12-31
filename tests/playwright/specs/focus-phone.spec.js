/**
 * Focus and Note Mode on phones, tablets and short landscape screens.
 *
 * Touch emulation (hasTouch + isMobile) gives a coarse pointer, which is what
 * the phone rules are scoped to. A desktop window keeps its layout.
 *
 * Covers:
 *  1. Focus at 390 and 768: every left panel has the same width.
 *  2. Focus at 844x390 (phone on its side): no panel box crosses the search bar.
 *  3. Focus at 390: the date and weather line sits under the top buttons.
 *  4. Note at 844: "Start focus" does not cross the note arrows.
 */

import { test, expect } from '@playwright/test';

const now = Date.now();
const soon = new Date(now + 3600e3);
const soonDay = soon.toISOString().slice(0, 10);
const soonTime = soon.toISOString().slice(11, 16);

function storage(defaultView) {
  return {
    undistracted_settings: {
      state: { quickTourSeenVersion: '5.0.0', whatsNewSeenVersion: '5.0.0', defaultView },
      version: 0,
    },
    widget_events: [
      { id: 'e1', title: 'Design review with the whole team', startDate: soonDay, startTime: soonTime, endDate: soonDay, endTime: soonTime },
    ],
    fm_pomodoro: {
      running: true, remaining: 1500, endTime: now + 1500e3, total: 1500,
      preset: '25m focus', sessionType: 'focus', soundEnabled: false, source: 'focus',
    },
    pomodoro_timer_state_pomodoro: {
      phase: 'focus', preset: '25m focus', duration: 1500, remaining: 1500,
      running: true, sessionType: 'focus', endTime: now + 1500e3, source: 'focus', host: '',
    },
  };
}

async function loadWith(page, entries) {
  await page.addInitScript((data) => {
    for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v));
  }, entries);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
}

/** Boxes of the visible left panels, the search bar and the top line. */
function layout(page) {
  return page.evaluate(() => {
    const box = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
    };
    const panels = [...document.querySelectorAll('.fm-left-panel > * > *')]
      .filter((el) => el.getBoundingClientRect().height > 0)
      .map(box);
    const input = document.querySelector('.fm-center-col input');
    return {
      panels,
      search: box(input?.closest('div')),
      topline: box(document.querySelector('.fm-topbar-center')),
    };
  });
}

const crosses = (a, b) => !(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y);

test.describe('Focus Mode on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('left panels share one width and the date line shows under the buttons', async ({ page }) => {
    await loadWith(page, storage('focus'));
    await expect(page.locator('.fm-left-panel')).toBeVisible();
    const { panels, topline } = await layout(page);
    expect(panels.length).toBeGreaterThanOrEqual(2);
    const widths = new Set(panels.map((p) => Math.round(p.width)));
    expect(widths.size, `panel widths: ${[...widths]}`).toBe(1);
    expect(topline, 'date line is in the DOM').not.toBeNull();
    expect(topline.height).toBeGreaterThan(0);
    expect(topline.y).toBeGreaterThan(60);
  });

  test('left panels share one width at 768 too', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await loadWith(page, storage('focus'));
    const { panels } = await layout(page);
    const widths = new Set(panels.map((p) => Math.round(p.width)));
    expect(widths.size).toBe(1);
  });
});

test.describe('Focus Mode on a phone on its side', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('panels stand clear of the search bar', async ({ page }) => {
    await loadWith(page, storage('focus'));
    const { panels, search } = await layout(page);
    expect(panels.length).toBeGreaterThanOrEqual(2);
    expect(search).not.toBeNull();
    for (const p of panels) {
      expect(crosses(p, search), `panel at ${p.x},${p.y} crosses the search bar`).toBe(false);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

test.describe('Note Mode on a phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('"Start focus" does not cross the note arrows', async ({ page }) => {
    // With a timer running its countdown takes the button's place.
    const { fm_pomodoro: _fm, pomodoro_timer_state_pomodoro: _widget, ...idle } = storage('note');
    await loadWith(page, idle);
    const start = page.getByRole('button', { name: /start focus/i }).first();
    await expect(start).toBeVisible();
    const arrows = page.locator('.notes-fullscreen-topbar button').filter({ hasNotText: /start focus/i });
    const sb = await start.boundingBox();
    const count = await arrows.count();
    for (let i = 0; i < count; i++) {
      const ab = await arrows.nth(i).boundingBox();
      if (!ab) continue;
      const overlap = !(sb.x + sb.width <= ab.x || ab.x + ab.width <= sb.x || sb.y + sb.height <= ab.y || ab.y + ab.height <= sb.y);
      expect(overlap, `"Start focus" overlaps a top button at ${ab.x},${ab.y}`).toBe(false);
    }
  });
});
