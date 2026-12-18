/**
 * Settings panel shell regression tests.
 *
 * Covers: opening Settings renders the two-pane dialog shell
 * (`.pocket-modal-shell`) and the left navigation rail (`.settings-rail`), the
 * rail fitting a short laptop screen, its type scale, tabpanel naming, the
 * keyboard contract and the Accounts sub menu.
 */

import { test, expect } from '@playwright/test';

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
    await expect(page.getByRole('tab', { name: 'About', exact: true })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await expect(page.getByRole('tab', { name: 'General', exact: true })).toHaveAttribute('aria-selected', 'true');
  });
});

test.describe('Settings rail on a short screen', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('every tab, About included, fits without scrolling', async ({ page }) => {
    await openSettings(page);

    const rail = page.locator('.settings-rail').first();
    const fits = await rail.evaluate((el) => el.scrollHeight <= el.clientHeight);
    expect(fits).toBe(true);

    const railBox = await rail.boundingBox();
    const aboutBox = await page.getByRole('tab', { name: 'About', exact: true }).boundingBox();
    expect(aboutBox.y + aboutBox.height).toBeLessThanOrEqual(railBox.y + railBox.height);
  });
});

test.describe('Accounts sub menu', () => {
  test('lists the services, moves with the arrow keys and names its panel', async ({ page }) => {
    await openSettings(page);
    await page.getByRole('tab', { name: 'Accounts', exact: true }).click();

    const sub = page.getByRole('tablist', { name: 'Accounts' });
    await expect(sub).toBeVisible();
    const google = sub.getByRole('tab', { name: /^Google/ });
    await expect(google).toHaveAttribute('aria-selected', 'true');

    await google.focus();
    await page.keyboard.press('ArrowDown');
    await expect(sub.getByRole('tab', { name: /^Spotify/ })).toBeFocused();
    await expect(sub.getByRole('tab', { name: /^Spotify/ })).toHaveAttribute('aria-selected', 'true');

    await expect(page.getByRole('tabpanel', { name: /^Spotify/ })).toBeVisible();
    // The old empty "Media" heading must not come back.
    await expect(page.getByText('Media', { exact: true })).toHaveCount(0);
  });
});
