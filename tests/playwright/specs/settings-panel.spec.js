/**
 * Settings panel shell regression tests.
 *
 * Covers: opening Settings renders the two-pane dialog shell
 * (`.pocket-modal-shell`) and the left navigation rail (`.settings-rail`), the
 * rail fitting a short laptop screen, its type scale, tabpanel naming, the
 * keyboard contract, the settings search and the Accounts & data tab.
 */

import { test, expect } from '@playwright/test';
import { asExtension } from '../asExtension.js';

test.use({ viewport: { width: 1440, height: 900 } });

async function openSettings(page) {
  await page.addInitScript(() => {
    localStorage.setItem('language', 'en');
    localStorage.setItem('app_mode', 'dark');
    localStorage.setItem(
      'undistracted_settings',
      JSON.stringify({
        state: { quickTourSeenVersion: '5.0.0', whatsNewSeenVersion: '5.0.0' },
        version: 0,
      }),
    );
    // A single Clock instance keeps the default widget grid (and its network
    // fetches) from mounting, so `networkidle` resolves deterministically.
    localStorage.setItem(
      'widget_instances',
      JSON.stringify({
        state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: {} },
        version: 0,
      }),
    );
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
}

test.describe('Settings panel shell', () => {
  test('settings dialog shell and rail are visible', async ({ page }) => {
    await openSettings(page);

    await expect(page.locator('.pocket-modal-shell')).toBeVisible();
    await expect(page.locator('.settings-rail')).toBeVisible();
  });

  test('rail type scale is one step below the row labels', async ({ page }) => {
    await openSettings(page);

    const rail = await page.locator('.settings-rail__item').first()
      .evaluate((el) => getComputedStyle(el).fontSize);
    const label = await page.locator('.settings-row__label').first()
      .evaluate((el) => getComputedStyle(el).fontSize);
    expect(rail).toBe('12px');
    expect(label).toBe('13px');
  });

  test('tabpanel is named by its tab', async ({ page }) => {
    await openSettings(page);

    await expect(page.getByRole('tabpanel', { name: 'General' })).toBeVisible();
  });

  test('Home and End jump to the first and last tab', async ({ page }) => {
    await openSettings(page);

    await page.getByRole('tab', { name: 'General', exact: true }).focus();
    await page.keyboard.press('End');
    await expect(page.getByRole('tab', { name: 'About & privacy', exact: true })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await expect(page.getByRole('tab', { name: 'General', exact: true })).toHaveAttribute('aria-selected', 'true');
  });
});

test.describe('Settings rail on a short screen', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('every tab, the last one included, fits without scrolling', async ({ page }) => {
    await openSettings(page);

    const rail = page.locator('.settings-rail').first();
    const fits = await rail.evaluate((el) => el.scrollHeight <= el.clientHeight);
    expect(fits).toBe(true);

    const railBox = await rail.boundingBox();
    const lastBox = await page.getByRole('tab', { name: 'About & privacy', exact: true }).boundingBox();
    expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(railBox.y + railBox.height);
  });
});

test.describe('Accounts & data', () => {
  test('shows both services, sync, backup and reset on one page', async ({ page }) => {
    await openSettings(page);
    await page.getByRole('tab', { name: 'Accounts & data', exact: true }).click();

    const panel = page.getByRole('tabpanel', { name: 'Accounts & data' });
    for (const id of ['account-google', 'account-spotify', 'sync', 'export', 'import', 'reset-all']) {
      await expect(panel.locator(`[data-setting="${id}"]`)).toBeVisible();
    }
    // One rail only: no second menu next to it, and no empty "Media" heading.
    await expect(page.getByRole('tablist')).toHaveCount(1);
    await expect(page.getByText('Media', { exact: true })).toHaveCount(0);
  });
});

test.describe('Settings search', () => {
  const field = (page) => page.getByRole('combobox', { name: 'Search settings' });

  // Settings is lazy: the field has focus once it has mounted, and keys pressed
  // before that go nowhere.
  async function openSearch(page) {
    await openSettings(page);
    await expect(field(page)).toBeFocused();
  }

  test('finds a setting by another name and lands on it', async ({ page }) => {
    await openSearch(page);
    await page.keyboard.type('dark mode');
    await expect(page.getByRole('option').first()).toContainText('Theme');
    await page.keyboard.press('Enter');

    await expect(page.getByRole('tab', { name: 'Appearance', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-setting="theme"]')).toBeFocused();
    await expect(field(page)).toHaveValue('');
  });

  test('lands on the note when the setting needs the extension', async ({ page }) => {
    await openSearch(page);

    await page.keyboard.type('reset notch');
    await page.getByRole('option', { name: /Reset Notch/ }).click();
    const note = page.getByRole('complementary', { name: 'The notch needs the extension' });
    await expect(note).toBeFocused();
    await expect(note).toBeInViewport();
  });

  test('moves through results with the arrow keys and scrolls to a far setting', async ({ page }) => {
    await page.addInitScript(asExtension);
    await openSearch(page);

    await page.keyboard.type('reset');
    await expect(page.getByRole('option').first()).toBeVisible();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('option').last()).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('option', { name: /Reset Notch/ }).click();

    const row = page.locator('[data-setting="notch-reset"]');
    await expect(row).toBeFocused();
    await expect(row).toBeInViewport();
  });

  test('Escape clears the search first and closes Settings with the next press', async ({ page }) => {
    await openSearch(page);

    await page.keyboard.type('zebra');
    await expect(page.getByText('No settings match "zebra"')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(field(page)).toHaveValue('');
    await expect(page.getByRole('tabpanel', { name: 'General' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.pocket-modal-shell')).toHaveCount(0);
  });

  test('"/" brings focus back to the search from anywhere in the dialog', async ({ page }) => {
    await openSettings(page);

    await page.getByRole('tab', { name: 'Notch', exact: true }).click();
    await page.keyboard.press('/');
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue('');
  });

  test('Tab stays inside the dialog while results are showing', async ({ page }) => {
    await openSearch(page);

    await page.keyboard.type('layout');
    await expect(page.getByRole('option').first()).toBeVisible();
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('dialog[open]')));
      expect(inside).toBe(true);
    }
  });
});
