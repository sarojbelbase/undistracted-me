/**
 * The canvas by touch: a hold opens a card's options, a swipe over a
 * card scrolls while arranging, a hold picks the card up, and it stays under the
 * finger while the page scrolls.
 */

import { test, expect } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true });

async function open(page, context) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    const types = ['clock', 'dateToday', 'weather', 'notes'];
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: types.map((t) => ({ id: t, type: t })), widgetSettings: {} },
      version: 0,
    }));
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { quickTourSeenVersion: '5.3.0', whatsNewSeenVersion: '5.3.0' },
      version: 0,
    }));
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-widget-type="clock"]', { timeout: 15000 });
  await page.waitForTimeout(800);
  const cdp = await context.newCDPSession(page);
  return (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
  });
}

async function slide(page, touch, from, to, steps = 12) {
  for (let i = 1; i <= steps; i++) {
    await touch('touchMove', from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
    await page.waitForTimeout(16);
  }
}

const card = (page, type) => page.locator(`.react-grid-item[data-widget-type="${type}"]`);
const middle = async (locator) => {
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const scrolled = (page) => page.evaluate(
  () => [...document.querySelectorAll('div')].find((d) => d.style.overflowY === 'scroll').scrollTop,
);
const order = (page) => page.$$eval('.react-grid-item[data-widget-type]', (cards) => cards
  .map((c) => [c.dataset.widgetType, c.getBoundingClientRect().y])
  .sort((a, b) => a[1] - b[1])
  .map(([type]) => type));

async function arrange(page) {
  await page.locator('[data-arrange-toggle]').tap();
  await expect(page.locator('.widget-arranging').first()).toBeVisible();
  await page.waitForTimeout(600);
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('holding a card opens its options, and only that shows them', async ({ page, context }) => {
    const touch = await open(page, context);
    const options = page.getByRole('button', { name: 'Widget options' }).first();
    await expect(options).toHaveCSS('opacity', '0');
    // Outside arrange mode a card is not a grid item yet.
    const at = await middle(page.locator('[data-widget-type="weather"]').first());
    await touch('touchStart', at.x, at.y);
    await expect(page.getByRole('menuitem').first()).toBeVisible();
    await touch('touchEnd');
    await expect(page.getByRole('menuitem').first()).toBeVisible();
  });

  test('a swipe over a card while arranging scrolls and moves nothing', async ({ page, context }) => {
    const touch = await open(page, context);
    await arrange(page);
    const before = await order(page);
    const from = await middle(card(page, 'weather'));
    await touch('touchStart', from.x, from.y);
    await slide(page, touch, from, { x: from.x, y: from.y - 250 }, 10);
    await touch('touchEnd');
    await expect.poll(() => scrolled(page)).toBeGreaterThan(50);
    await expect(page.locator('.react-draggable-dragging')).toHaveCount(0);
    expect(await order(page)).toEqual(before);
  });

  test('hold and drag puts a card above the others', async ({ page, context }) => {
    const touch = await open(page, context);
    await arrange(page);
    const from = await middle(card(page, 'weather'));
    await touch('touchStart', from.x, from.y);
    await expect(page.locator('.widget-held')).toHaveCount(1);
    await slide(page, touch, from, { x: from.x, y: 110 }, 20);
    await touch('touchEnd');
    await expect(page.locator('.react-draggable-dragging, .widget-held')).toHaveCount(0);
    await expect.poll(() => order(page)).toEqual(['weather', 'clock', 'dateToday', 'notes']);
  });
});

test.describe('on a tablet', () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  test('the card in hand stays by the finger while the page scrolls', async ({ page, context }) => {
    const touch = await open(page, context);
    await arrange(page);
    const from = await middle(card(page, 'clock'));
    await touch('touchStart', from.x, from.y);
    await expect(page.locator('.widget-held')).toHaveCount(1);
    const finger = 790;
    await slide(page, touch, from, { x: from.x, y: finger });
    for (let i = 0; i < 4; i++) {
      await page.waitForTimeout(150);
      const at = await middle(card(page, 'clock'));
      expect(Math.abs(at.y - finger)).toBeLessThan(60);
    }
    expect(await scrolled(page)).toBeGreaterThan(200);
    await touch('touchEnd');
    await expect(page.locator('.react-draggable-dragging')).toHaveCount(0);
  });
});
