/**
 * Settings on a phone (390 x 844, touch).
 *
 * Covers: on every tab each row's words keep at least 150px (a wide control
 * goes under its name), the picked tab sits inside the rail row, the page does
 * not scroll sideways, and the search field is at least 40px tall to a finger.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function openSettings(page) {
  await page.addInitScript(() => {
    localStorage.setItem('language', 'en');
    localStorage.setItem('app_mode', 'light');
    localStorage.setItem(
      'undistracted_settings',
      JSON.stringify({
        state: { quickTourSeenVersion: '5.0.0', whatsNewSeenVersion: '5.0.0' },
        version: 0,
      }),
    );
    localStorage.setItem(
      'widget_instances',
      JSON.stringify({
        state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: {} },
        version: 0,
      }),
    );
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Settings', exact: true }).tap();
  await expect(page.locator('.settings-rail')).toBeVisible();
}

test.describe('Settings on a phone', () => {
  test('every tab keeps its row words readable and its picked tab in view', async ({ page }) => {
    await openSettings(page);

    const tabs = page.locator('.settings-rail [role="tab"]');
    const count = await tabs.count();
    expect(count).toBeGreaterThan(5);

    for (let i = 0; i < count; i += 1) {
      const tab = tabs.nth(i);
      await tab.tap();
      await page.waitForTimeout(150);

      const report = await page.evaluate(() => {
        const rail = document.querySelector('.settings-rail');
        const active = document.querySelector('.settings-rail [role="tab"][aria-selected="true"]');
        const railBox = rail.getBoundingClientRect();
        const activeBox = active ? active.getBoundingClientRect() : null;
        const scroll = document.querySelector('.settings-scroll');
        const narrow = [...document.querySelectorAll('.settings-row__text')]
          .filter((el) => el.offsetParent !== null)
          .map((el) => ({ text: el.textContent.trim().slice(0, 30), width: Math.round(el.getBoundingClientRect().width) }))
          .filter((row) => row.width < 150);
        return {
          pageSideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          bodySideways: scroll ? scroll.scrollWidth - scroll.clientWidth : 0,
          pickedInRail: activeBox
            ? activeBox.left >= railBox.left - 1 && activeBox.right <= railBox.right + 1
            : false,
          narrow,
        };
      });

      const label = (await tab.textContent()) || `tab ${i}`;
      expect(report.narrow, `row words too narrow on "${label.trim()}"`).toEqual([]);
      expect(report.pickedInRail, `picked tab not in view on "${label.trim()}"`).toBe(true);
      expect(report.pageSideways, `page scrolls sideways on "${label.trim()}"`).toBeLessThanOrEqual(1);
      expect(report.bodySideways, `settings body scrolls sideways on "${label.trim()}"`).toBeLessThanOrEqual(1);
    }
  });

  test('the settings search is at least 40px tall to a finger', async ({ page }) => {
    await openSettings(page);

    const field = page.locator('.settings-search > [data-grain]');
    await expect(field).toBeVisible();
    const box = await field.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(40);
  });
});
