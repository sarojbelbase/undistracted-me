/**
 * Settings panel shell regression tests.
 *
 * Covers: opening Settings renders the two-pane dialog shell
 * (`.pocket-modal-shell`) and the left navigation rail (`.settings-rail`).
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test.describe('Settings panel shell', () => {
  test('settings dialog shell and rail are visible', async ({ page }) => {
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

    await expect(page.locator('.pocket-modal-shell')).toBeVisible();
    await expect(page.locator('.settings-rail')).toBeVisible();
  });
});
