/**
 * Page Watcher: from an address to a row that says what is on the page.
 *
 * Covers:
 *  1. The dialog reads the page and shows what each choice sees right now.
 *  2. The new row has a value at once, without waiting for a first check.
 *  3. Hover shows the actions without moving the row; pausing says so.
 *  4. The expanded view opens a row to what changed, and that marks it as read.
 *
 * Out of scope (by design): background checks, notifications and picking a part
 * on the page, which need the service worker.
 */

import { test, expect } from '@playwright/test';
import { asExtension } from '../asExtension.js';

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
  const PAGE = '<title>Camera lens | Example</title><h1>Camera lens</h1><p>Price <b>$449.00</b></p><p>Sold out</p>';
  const open = async (page, extra = {}) => {
    await page.addInitScript((entries) => {
      for (const [k, v] of Object.entries(entries)) {
        localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      }
    }, { ...baseStorage(), ...extra });
    await page.route('https://example.com/**', (route) => route.fulfill({
      contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: PAGE,
    }));
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  };
  const stored = (page) => page.evaluate(async () => (
    (await window.chrome?.storage?.local.get('watcher:items'))?.['watcher:items'] ?? JSON.parse(localStorage.getItem('watcher:items'))
  ));

  test('add a watch from what the page says, then pause it', async ({ page }) => {
    await page.addInitScript(asExtension);
    await open(page);
    await widget(page).getByRole('button', { name: 'Watch a page' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Watch a page' });
    await dialog.getByLabel('Page address').fill('example.com/item');
    await expect(dialog.getByText('We can read this page')).toBeVisible();
    await expect(dialog.getByText('Camera lens', { exact: true })).toBeVisible();

    // The price was found, so it is the first choice. A word says if it is there.
    await dialog.getByRole('button', { name: 'Next: What to watch' }).click();
    const price = dialog.getByRole('radio', { name: /The price/ });
    await expect(price).toHaveAttribute('aria-checked', 'true');
    await expect(price).toContainText('$449 right now');
    await dialog.getByRole('radio', { name: /A word/ }).click();
    await dialog.getByLabel('Word or sentence').fill('sold out');
    await expect(dialog.getByRole('radio', { name: /A word/ })).toContainText('It is there now');
    await price.click();

    await dialog.getByRole('button', { name: 'Next: Check' }).click();
    await expect(dialog.getByRole('listitem')).toContainText('$449');
    await dialog.getByLabel('Name').fill('Example item');
    await dialog.getByRole('button', { name: 'Watch this' }).click();
    await expect(dialog).toBeHidden();

    // The row has the price already, and never a web address or a selector.
    const row = widget(page).getByRole('listitem').filter({ hasText: 'Example item' });
    await expect(row).toContainText('$449');
    await expect(row).not.toContainText('example.com');

    // Hovering shows the actions over the row; the row keeps its height.
    const before = await row.boundingBox();
    await row.hover();
    await expect(row.getByRole('button', { name: 'Edit watch' })).toBeVisible();
    await expect(row.getByRole('button', { name: 'Delete watch' })).toBeVisible();
    const after = await row.boundingBox();
    expect(Math.abs(after.height - before.height)).toBeLessThan(0.5);

    await row.getByRole('button', { name: 'Pause checks' }).click();
    await expect(row.getByRole('button', { name: 'Resume checks' })).toBeAttached();
    await expect(row.getByText('Paused', { exact: true })).toBeVisible();

    await expect.poll(async () => (await stored(page))[0].enabled).toBe(false);
    const items = await stored(page);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'price', value: '$449.00', url: 'https://example.com/item' });
  });

  test('a row opens to its history in the expanded view and is read then', async ({ page }) => {
    const now = Date.now();
    await open(page, {
      'watcher:items': [{
        id: 'w1', url: 'https://example.com/item', title: 'Camera lens', kind: 'price', selector: '', regex: '', interval: 30,
        enabled: true, createdAt: 1, signature: '$449', there: true, value: '$449', prevValue: '$499', newChange: true,
        lastCheckedAt: now, lastChangedAt: now - 7200e3, status: 'changed', error: null,
        history: [
          { at: now - 7200e3, type: 'price', from: '$499', to: '$449' },
          { at: now - 172800e3, type: 'appeared', from: null, to: '$499' },
        ],
      }],
    });
    await widget(page).getByRole('button', { name: /^Camera lens/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Page Watcher' });
    const row = dialog.getByRole('button', { name: /Camera lens/ });
    await expect(row).toHaveAttribute('aria-expanded', 'true');
    await expect(dialog.getByText('Now on the page: $499')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Open page' })).toBeVisible();
    await expect.poll(async () => (await stored(page))[0].newChange).toBe(false);
    await row.click();
    await expect(row).toHaveAttribute('aria-expanded', 'false');
  });
});
