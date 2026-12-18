/**
 * Page Watcher card-face smoke test (5.1.0 R-05 row treatment).
 *
 * Covers:
 *  1. Adding a watch through the "Watch a page" dialog.
 *  2. The row shows a state glyph in its trailing slot.
 *  3. Hover swaps the glyph for the pause/delete actions without changing the
 *     row height.
 *  4. Pausing from that hover action flips the row to the paused state.
 *
 * Out of scope (by design): background checks, notifications and the expanded
 * library, which need the service worker or network.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

function baseStorage() {
  return {
    showWidgets: 'true',
    app_mode: 'dark',
    language: 'en',
    undistracted_settings: { state: { quickTourSeenVersion: '5.0.0' }, version: 0 },
    widget_instances: {
      state: { instances: [{ id: 'watcher', type: 'watcher' }], widgetSettings: {} },
      version: 0,
    },
  };
}

const widget = (page) => page.locator('.react-grid-item').first();

test.describe('Page Watcher widget', () => {
  test('add a watch, see its state glyph and swap to actions on hover', async ({ page }) => {
    await page.addInitScript((entries) => {
      for (const [k, v] of Object.entries(entries)) {
        localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      }
    }, baseStorage());
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForSelector('.react-grid-item', { timeout: 15000 });

    await expect(widget(page).getByText('Page Watcher', { exact: true })).toBeVisible();

    // Add a watch. The header plus and the empty-state button share the name;
    // the header one comes first in the DOM.
    await widget(page).getByRole('button', { name: 'Watch a page' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Watch a page' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Page URL').fill('https://example.com/item');
    await dialog.getByRole('button', { name: 'Add name' }).click();
    await dialog.getByLabel('Name').fill('Example item');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();

    // The new row: a favicon plate, title, status line and a trailing glyph.
    const row = widget(page).getByRole('listitem').filter({ hasText: 'Example item' });
    await expect(row).toBeVisible();
    const trail = row.getByTitle('Waiting for first check');
    await expect(trail).toBeVisible();
    await expect(trail.locator('svg')).toHaveCount(1);
    // Nothing is paused yet, so the delete action is not in the trailing slot.
    await expect(row.getByRole('button', { name: 'Pause checks' })).toBeHidden();

    // Hovering swaps the glyph for the actions; the row keeps its height.
    const before = await row.boundingBox();
    await row.hover();
    await expect(row.getByRole('button', { name: 'Pause checks' })).toBeVisible();
    await expect(row.getByRole('button', { name: 'Delete watch' })).toBeVisible();
    await expect(trail).toBeHidden();
    const after = await row.boundingBox();
    expect(before).not.toBeNull();
    expect(after).not.toBeNull();
    expect(Math.abs(after.height - before.height)).toBeLessThan(0.5);

    // Pause from the hover action: the row flips to the paused state.
    await row.getByRole('button', { name: 'Pause checks' }).click();
    await expect(row.getByRole('button', { name: 'Resume checks' })).toBeVisible();

    // The row announces the paused state even while the action holds focus.
    await expect(row).toHaveAttribute('aria-label', /Paused/);

    // Once focus and hover leave the row, the paused glyph returns to the
    // trailing slot (the app keeps the actions visible while focus-within).
    await page.evaluate(() => document.activeElement?.blur());
    await page.mouse.move(10, 10);
    await expect(row.getByTitle('Paused')).toBeVisible();
    await expect(row.getByText('Paused', { exact: true })).toBeVisible();

    // The watch persisted with enabled: false.
    const items = await page.evaluate(() => JSON.parse(localStorage.getItem('watcher:items')));
    expect(items).toHaveLength(1);
    expect(items[0].enabled).toBe(false);
  });
});
