/**
 * Countdown pinning end-to-end tests.
 *
 * Covers:
 *  1. With two countdown instances on the canvas, pinning an event from the
 *     Events widget opens the "Pin to countdown" chooser listing both faces.
 *  2. Selecting one face writes the pin to that countdown instance's storage key.
 *
 * Out of scope (by design): the pin chooser's face hints for calendar events
 * depend on Google Calendar data, which is unavailable in the plain browser
 * harness.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

// ── Helpers ───────────────────────────────────────────────────────────────────

/** A future date as YYYY-MM-DD, so the seeded event stays "upcoming". */
function futureDateStr(days = 5) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Base localStorage seeds: an Events widget plus TWO countdown instances, so
 * pinning has to ask which face to target (the chooser only opens at 2+).
 */
function baseStorage(extra = {}) {
  const date = futureDateStr();
  return {
    showWidgets: 'true',
    app_mode: 'dark',
    language: 'en',
    undistracted_settings: { state: { quickTourSeenVersion: '5.0.0' }, version: 0 },
    widget_instances: {
      state: {
        instances: [
          { id: 'events', type: 'events' },
          { id: 'countdown', type: 'countdown' },
          { id: 'countdown_2', type: 'countdown' },
        ],
        widgetSettings: {},
      },
      version: 0,
    },
    widget_events: [
      { id: 'ev1', title: 'Board Meeting', startDate: date, startTime: '10:00', endTime: '11:00' },
    ],
    countdown_events: [
      { id: 'cd1', title: 'Launch', targetDate: date, targetTime: '', repeat: 'none' },
    ],
    ...extra,
  };
}

async function loadWith(page, storage = {}) {
  await page.addInitScript((entries) => {
    for (const [k, v] of Object.entries(entries)) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }, storage);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
}

/** Open the pin chooser from the Events widget's event-row "More actions" menu. */
async function openPinChooser(page) {
  const eventsWidget = page.locator('.react-grid-item').filter({ hasText: 'Events' });
  await eventsWidget.getByText('Board Meeting').hover();
  await eventsWidget.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Count down to this' }).click();
  return page.getByRole('dialog', { name: 'Pin to countdown' });
}

// ─────────────────────────────────────────────────────────────────────────────

test.describe('Countdown pinning', () => {
  test('pinning with two countdowns opens the chooser listing both faces', async ({ page }) => {
    await loadWith(page, baseStorage());

    const chooser = await openPinChooser(page);

    await expect(chooser).toBeVisible();
    await expect(chooser.getByText('Countdown', { exact: true })).toBeVisible();
    await expect(chooser.getByText('Countdown 2', { exact: true })).toBeVisible();
  });

  test('selecting a face writes the pin to that countdown instance', async ({ page }) => {
    await loadWith(page, baseStorage());

    const chooser = await openPinChooser(page);
    await chooser.getByRole('button', { name: 'Countdown 2', exact: true }).click();
    await expect(chooser).toHaveCount(0);

    const pinned = await page.evaluate(() => ({
      primary: JSON.parse(localStorage.getItem('countdown_pinned_countdown') || 'null'),
      second: JSON.parse(localStorage.getItem('countdown_pinned_countdown_2') || 'null'),
    }));
    expect(pinned.primary).toBeNull();
    expect(pinned.second).toEqual({ type: 'event', eventId: 'ev1' });
  });
});
