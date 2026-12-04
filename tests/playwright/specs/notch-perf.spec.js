/**
 * Notch 5.3.0 strip: performance spec.
 *
 * Drives the renderer through the same harness as `notch-strip.spec.js` and
 * asserts the Q-3 "no lag" acceptance criteria that are observable headlessly:
 *   - mount produces no long task (> 50 ms),
 *   - 50 open and close cycles produce no long task, and
 *   - the JS heap stays flat across those cycles (no unbounded growth).
 *
 * "No message on load" (P1) is covered by inspection in `notch.js`: the boot
 * performs a single `chrome.storage.local.get` and sends no message at mount.
 * "One style recalc per frame while opening" (P6/P7) is approximated here by
 * the no-long-task assertion on the open transition; a style recalc that stalls
 * a frame would surface as a long task.
 *
 * `longtask` and `performance.memory` are Chromium-only, so this spec skips on
 * Firefox (the renderer's cross-browser behaviour is covered by
 * `notch-strip.spec.js`).
 */

import { test, expect } from '@playwright/test';

const OPEN_DELAY = 120;
const CLOSE_DELAY = 260;
const CYCLES = 50;
const LONG_TASK_MS = 50;
const HEAP_GROWTH_BYTES = 8 * 1024 * 1024; // 8 MB tolerance for first-cycle allocation

const NOW = Date.UTC(2026, 11, 4, 12, 0, 0);

function richSnapshot() {
  return {
    pomodoro: { endTime: NOW + 10 * 60 * 1000, duration: 1500, sessionType: 'focus' },
    tasks: { pending: 2, dueSoon: 0, overdue: 0, top: [{ title: 'Write report', due: '2026-12-05' }] },
    events: [{ title: 'Design review', startMs: NOW + 60 * 60 * 1000 }],
    feed: [],
    feedSeenAt: 0,
    media: { title: 'Lofi mix', artist: 'Night radio', playing: true },
    budget: { host: 'example.com', limitMin: 60, usedMs: 600000 },
    date: { en: 'Dec 4', ne: 'Mangsir 19' },
    weather: { temperature: 21, description: 'Clear' },
    topSites: [{ title: 'GitHub', host: 'github.com', url: 'https://github.com' }],
    bookmarks: [],
    countdown: null,
  };
}

test.describe('performance', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium-only perf probes');

  test('mounts and cycles with no long task and flat memory', async ({ page }) => {
    test.setTimeout(90_000);

    await page.goto('/');
    await page.waitForFunction(() => window.__notch != null);

    // A heavy page so layout and style work are non-trivial while the strip
    // opens and closes.
    await page.evaluate(() => {
      const host = document.createElement('div');
      host.id = 'heavy';
      for (let i = 0; i < 5000; i += 1) {
        const d = document.createElement('div');
        d.textContent = 'row ' + i;
        host.appendChild(d);
      }
      document.body.appendChild(host);

      window.__longTasks = [];
      if ('PerformanceObserver' in window) {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) window.__longTasks.push(entry.duration);
        }).observe({ entryTypes: ['longtask'] });
      }
    });

    const mountIt = (snapshot) =>
      page.evaluate(
        (o) => window.__notch.mount(o),
        { now: NOW, snapshot, settings: { behavior: { trigger: 'hover' } } },
      );

    await mountIt(richSnapshot());

    const center = async () => {
      const box = await page.locator('.n-hit').boundingBox();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };

    const memBefore = await page.evaluate(() =>
      performance.memory ? performance.memory.usedJSHeapSize : 0,
    );

    for (let i = 0; i < CYCLES; i += 1) {
      const c = await center();
      await page.mouse.move(c.x, c.y);
      await page.waitForTimeout(OPEN_DELAY + 60);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(CLOSE_DELAY + 60);
    }

    const longTasks = await page.evaluate(() => window.__longTasks || []);
    const overThreshold = longTasks.filter((d) => d > LONG_TASK_MS);

    // The strip's own work never blocks a frame for over 50 ms.
    expect(overThreshold).toEqual([]);

    const memAfter = await page.evaluate(() =>
      performance.memory ? performance.memory.usedJSHeapSize : 0,
    );
    if (memBefore > 0 && memAfter > 0) {
      // Flat after 50 cycles: growth stays under the first-cycle allowance.
      expect(memAfter - memBefore).toBeLessThan(HEAP_GROWTH_BYTES);
    }
  });
});
