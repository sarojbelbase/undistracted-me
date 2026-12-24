/**
 * Notch 5.3.0 strip: content-script renderer end-to-end spec.
 *
 * Drives the dependency-free renderer (app/content/notchView.js) directly via a
 * small bundled harness page (tests/playwright/notch-harness), so the hover
 * intent, Escape, Look Away, theme, tray and forceView behaviours are asserted
 * headlessly without loading the extension. See the report in
 * tests/playwright/notch-harness for why this harness was chosen over an
 * extension-loading fixture.
 *
 * Boot-level coverage notes:
 *  1. The DEV-only `data-msgs` / `data-mount-ms` markers are asserted at the
 *     build level (below): the production content-script bundle must not
 *     contain either string.
 *  2. Fullscreen hide (the `#um-notch` host becomes `display:none` while
 *     `document.fullscreenElement` is set, restored on exit) lives in the boot
 *     script `app/content/notch.js` in `addPageListeners`:
 *       document.addEventListener('fullscreenchange', () => {
 *         if (host) host.style.display = document.fullscreenElement ? 'none' : '';
 *         scheduleTick();
 *       });
 *     This is covered by code inspection, not a browser fixture: headless
 *     Chromium does not load MV3 extensions, so the extension-loading path is
 *     not exercised here.
 */

import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const OPEN_DELAY = 120;
const CLOSE_DELAY = 260;

// A fixed clock so seeded timers stay live relative to the renderer's `now`.
const NOW = Date.UTC(2026, 11, 4, 12, 0, 0);

// ── Helpers ───────────────────────────────────────────────────────────────────

async function gotoHarness(page) {
  await page.goto('/');
  await page.waitForFunction(() => window.__notch != null);
}

async function mount(page, opts = {}) {
  await page.evaluate((o) => window.__notch.mount(o), opts);
}

async function read(page) {
  return page.evaluate(() => window.__notch.read());
}

async function notchCenter(page) {
  const box = await page.locator('.n-hit').boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function hoverNotch(page) {
  const c = await notchCenter(page);
  await page.mouse.move(c.x, c.y);
}

async function leaveNotch(page) {
  await page.mouse.move(0, 0);
}

/** An empty notch, so it sits in `rest` with no live content. */
async function mountRest(page) {
  await mount(page, { now: NOW, snapshot: {}, settings: { behavior: { trigger: 'hover' } } });
}

/** A running focus pomodoro snapshot (duration is in seconds). */
function pomodoroSnapshot() {
  return {
    pomodoro: { endTime: NOW + 10 * 60 * 1000, duration: 1500, sessionType: 'focus' },
    tasks: { pending: 0, dueSoon: 0, overdue: 0, top: [] },
    events: [],
    feed: [],
    feedSeenAt: 0,
  };
}

/** Enough module content to push the strip past one row. */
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
    topSites: [
      { title: 'GitHub', host: 'github.com', url: 'https://github.com' },
      { title: 'News', host: 'news.ycombinator.com', url: 'https://news.ycombinator.com' },
      { title: 'Docs', host: 'developer.mozilla.org', url: 'https://developer.mozilla.org' },
    ],
    bookmarks: [],
    countdown: null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Hover intent
// ─────────────────────────────────────────────────────────────────────────────

test.describe('hover intent', () => {
  test.beforeEach(async ({ page }) => {
    await gotoHarness(page);
    await mountRest(page);
  });

  test('sits in rest by default with no live content', async ({ page }) => {
    const s = await read(page);
    expect(s.dataView).toBe('rest');
  });

  test('a hover shorter than the open delay does not open', async ({ page }) => {
    await hoverNotch(page);
    await leaveNotch(page);
    // 200ms is past the 120ms open delay, so if the enter timer had not been
    // cancelled by the quick leave, it would have opened by now.
    await page.waitForTimeout(200);
    expect((await read(page)).dataView).toBe('rest');
  });

  test('a hover longer than the open delay opens the strip', async ({ page }) => {
    await hoverNotch(page);
    await page.waitForTimeout(OPEN_DELAY + 180);
    expect((await read(page)).dataView).toBe('open');
  });

  test('moving off closes after the close delay', async ({ page }) => {
    await hoverNotch(page);
    await page.waitForTimeout(OPEN_DELAY + 180);
    expect((await read(page)).dataView).toBe('open');

    await leaveNotch(page);
    await page.waitForTimeout(100);
    expect((await read(page)).dataView).toBe('open');

    await page.waitForTimeout(CLOSE_DELAY + 140);
    expect((await read(page)).dataView).toBe('rest');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Escape
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Escape', () => {
  test.beforeEach(async ({ page }) => {
    await gotoHarness(page);
    await mountRest(page);
  });

  test('Escape closes an open strip', async ({ page }) => {
    await hoverNotch(page);
    await page.waitForTimeout(OPEN_DELAY + 180);
    expect((await read(page)).dataView).toBe('open');

    // The keydown listener lives on the notch root, so focus must be inside it.
    await page.evaluate(() => {
      document.querySelector('#um-notch').shadowRoot.querySelector('.n-tab').focus();
    });
    await page.keyboard.press('Escape');
    expect((await read(page)).dataView).toBe('rest');
  });

  test('Escape unpins a pinned strip', async ({ page }) => {
    await hoverNotch(page);
    await page.waitForTimeout(OPEN_DELAY + 180);

    await page.locator('button[aria-label="Keep notch open"]').click();
    const pinned = await read(page);
    expect(pinned.pinPressed).toBe('true');
    expect(pinned.pinLabel).toBe('Unpin notch');
    expect(pinned.dataView).toBe('open');

    await page.keyboard.press('Escape');
    expect((await read(page)).dataView).toBe('rest');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2b. Real mouse input through a CLOSED shadow root
// ─────────────────────────────────────────────────────────────────────────────
//
// The content script attaches a closed root, so a document-level listener sees
// the host element and never the nodes inside. Every control must still take a
// click: a pointerdown inside the notch is not an outside click.

async function centerOf(page, selector, nth = 0) {
  const c = await page.evaluate(([sel, n]) => window.__notch.centerOf(sel, n), [selector, nth]);
  if (!c) throw new Error(`no node for ${selector}`);
  return c;
}

async function clickInNotch(page, selector, nth = 0) {
  const c = await centerOf(page, selector, nth);
  await page.mouse.move(c.x, c.y, { steps: 4 });
  await page.mouse.down();
  await page.mouse.up();
}

test.describe('input through a closed shadow root', () => {
  test.beforeEach(async ({ page }) => {
    await gotoHarness(page);
    await mount(page, { closed: true, now: NOW, snapshot: {}, settings: { behavior: { trigger: 'hover' } } });
    // Locators cannot reach into a closed root, so aim the mouse by coordinates.
    const c = await centerOf(page, '.n-hit');
    await page.mouse.move(c.x, c.y);
    await page.waitForTimeout(OPEN_DELAY + 180);
    expect((await read(page)).dataView).toBe('open');
  });

  test('Hide says what it did and offers an undo', async ({ page }) => {
    await clickInNotch(page, '[aria-label="Hide on this site"]');
    expect((await read(page)).dataView).toBe('bye');
    await page.waitForTimeout(250);
    await clickInNotch(page, '.n-bye button');
    expect(await page.evaluate(() => window.__notch.actions.map((a) => a.type))).toEqual(['hide', 'unhide']);
    expect((await read(page)).dataView).toBe('open');
  });

  test('clicking Save opens its panel and the panel stays open', async ({ page }) => {
    await clickInNotch(page, '[data-act=save]');
    await page.waitForTimeout(250);
    expect((await read(page)).dataView).toBe('open');
    expect(await page.evaluate(() => window.__notch.centerOf('.n-pop[data-show] .n-btn--primary'))).not.toBeNull();
  });

  test('the Save button in the panel fires the save action', async ({ page }) => {
    await clickInNotch(page, '[data-act=save]');
    await page.waitForTimeout(250);
    await clickInNotch(page, '.n-pop[data-show] .n-btn--primary');
    const types = await page.evaluate(() => window.__notch.actions.map((a) => a.type));
    expect(types).toContain('save');
  });

  test('the pin button pins and the strip stays open', async ({ page }) => {
    await clickInNotch(page, 'button[aria-label="Keep notch open"]');
    expect((await read(page)).pinPressed).toBe('true');
    await page.waitForTimeout(150);
    expect((await read(page)).dataView).toBe('open');
  });

  test('a click on the page still closes the strip', async ({ page }) => {
    await page.mouse.move(5, 400);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(CLOSE_DELAY + 150);
    expect((await read(page)).dataView).toBe('rest');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. A quiet bar, Look Away and theme
// ─────────────────────────────────────────────────────────────────────────────

test.describe('quiet bar, Look Away and theme', () => {
  test.beforeEach(async ({ page }) => {
    await gotoHarness(page);
  });

  test('a running pomodoro and a soon event leave the closed notch at rest', async ({ page }) => {
    await mount(page, {
      now: NOW,
      snapshot: { ...pomodoroSnapshot(), events: [{ title: 'Standup', startMs: NOW + 5 * 60 * 1000 }] },
    });
    const s = await read(page);
    expect(s.dataView).toBe('rest');
  });

  test('a Look Away break replaces the bar with a countdown', async ({ page }) => {
    await mount(page, { now: NOW, snapshot: { lookaway: { dueAt: NOW, shownAt: NOW - 15_000 } } });
    const s = await read(page);
    expect(s.dataView).toBe('break');
    expect(s.breakLabel).toBe('45');
  });

  test('the app theme decides light or dark', async ({ page }) => {
    await mount(page, { now: NOW, snapshot: { theme: { dark: false, accent: '#111111', fg: '#ffffff' } } });
    expect((await read(page)).dataTheme).toBe('light');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. More tray
// ─────────────────────────────────────────────────────────────────────────────

test.describe('More tray', () => {
  test('overflow renders the +N chip and reveals the tray rows', async ({ page }) => {
    await gotoHarness(page);
    await mount(page, { now: NOW, host: 'example.com', snapshot: richSnapshot() });
    await hoverNotch(page);
    await page.waitForTimeout(OPEN_DELAY + 180);

    const before = await read(page);
    expect(before.morePresent).toBe(true);
    expect(before.moreText).toMatch(/^\+[1-9]\d*$/);
    expect(before.rowCount).toBeGreaterThanOrEqual(2);
    const rows = before.rowCount;
    const beforeH = parseInt(before.shellH, 10);

    await page.locator('.n-more').click();
    const after = await read(page);
    expect(after.moreExpanded).toBe('true');
    expect(after.moreText).toBe('Less');
    expect(after.rowCount).toBe(rows);
    expect(parseInt(after.shellH, 10)).toBeGreaterThan(beforeH);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4b. Panels
// ─────────────────────────────────────────────────────────────────────────────

test.describe('panels', () => {
  const box = (page, selector) => page.evaluate((sel) => {
    const { x, y, width, height } = document.querySelector('#um-notch').shadowRoot.querySelector(sel).getBoundingClientRect();
    return { x, y, right: x + width, bottom: y + height };
  }, selector);

  for (const position of ['top', 'bottom', 'left', 'right']) {
    test(`stay on screen and clear of the strip on the ${position} edge`, async ({ page }) => {
      await gotoHarness(page);
      await mount(page, { now: NOW, snapshot: richSnapshot(), settings: { position, forceView: 'open' } });
      for (const button of ['[data-act=save]', '[data-act=block]', '[data-mod=tasks] .n-th']) {
        await page.locator(button).click();
        await page.waitForTimeout(260);
        const panel = await box(page, '.n-pop');
        const strip = await box(page, '.n-shell');
        expect(panel.x).toBeGreaterThanOrEqual(8);
        expect(panel.right).toBeLessThanOrEqual(1440 - 8);
        if (position === 'bottom') expect(panel.bottom).toBeLessThanOrEqual(strip.y);
        else expect(panel.y).toBeGreaterThanOrEqual(strip.bottom);
      }
    });
  }

  test('the tools and the window controls stay at the two ends of the strip', async ({ page }) => {
    await gotoHarness(page);
    await page.setViewportSize({ width: 420, height: 700 });
    await mount(page, { now: NOW, snapshot: richSnapshot(), settings: { forceView: 'open' } });
    await page.waitForTimeout(250);
    const strip = await box(page, '.n-shell');
    expect(strip.x).toBeGreaterThanOrEqual(0);
    expect((await box(page, '[data-act=save]')).x - strip.x).toBeCloseTo(8, 0);
    expect(strip.right - (await box(page, '[aria-label="Notch settings"]')).right).toBeCloseTo(8, 0);
  });

  test('opened with the keyboard, nothing scrolls and Escape gives the focus back', async ({ page }) => {
    await gotoHarness(page);
    await mount(page, { now: NOW, snapshot: richSnapshot() });
    await page.locator('.n-tab').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.querySelector('#um-notch').shadowRoot.querySelector('.n-shell').scrollTop)).toBe(0);
    await page.keyboard.press('Enter');
    await expect(page.locator('.n-pop[data-show]')).toContainText('Watch this page');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-act=watch]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('.n-tab')).toBeFocused();
    expect((await read(page)).dataView).toBe('rest');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. forceView
// ─────────────────────────────────────────────────────────────────────────────

test.describe('forceView', () => {
  test('forceView open pins the strip open on mount', async ({ page }) => {
    await gotoHarness(page);
    await mount(page, { now: NOW, snapshot: {}, settings: { forceView: 'open' } });
    expect((await read(page)).dataView).toBe('open');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. Production bundle: DEV-only markers
// ─────────────────────────────────────────────────────────────────────────────

test.describe('production bundle', () => {
  test('the content-script bundle drops data-msgs and data-mount-ms', async () => {
    const assets = join(process.cwd(), 'dist', 'assets');
    const files = readdirSync(assets).filter(
      (f) => f.startsWith('app-content-notch') && f.endsWith('.js'),
    );
    expect(files.length).toBeGreaterThan(0);
    const bundle = files.map((f) => readFileSync(join(assets, f), 'utf8')).join('\n');
    expect(bundle).not.toContain('data-msgs');
    expect(bundle).not.toContain('data-mount-ms');
  });
});
