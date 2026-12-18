/**
 * A widget's settings must read the saved value at every size. Page Watcher
 * used to hand its Settings the number of rows the resized card drew, so after
 * a resize the control matched no option and edits looked ignored.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

const watch = (n) => ({
  id: `w${n}`, url: `https://site${n}.example.com`, title: `Site ${n}`, selector: '', regex: '',
  interval: 30, enabled: true, createdAt: n, signature: null, value: null, prevValue: null,
  newChange: false, lastCheckedAt: null, lastChangedAt: null, status: 'idle', error: null,
});

test('Page Watcher settings show the saved value on a resized card', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('language', 'en');
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { quickTourSeenVersion: '5.3.0', whatsNewSeenVersion: '5.3.0' }, version: 0,
    }));
  });
  await page.addInitScript((items) => {
    localStorage.setItem('watcher:items', JSON.stringify(items));
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: [{ id: 'watcher', type: 'watcher' }], widgetSettings: { watcher: { widgetItems: 5 } } },
      version: 0,
    }));
    // 2x3 (not the 2x2 default): the card draws every watch, not widgetItems
    if (!sessionStorage.getItem('__seeded')) {
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('widget_grid_layouts', JSON.stringify({ lg: [{ i: 'watcher', x: 0, y: 0, w: 8, h: 15 }] }));
    }
  }, [1, 2, 3, 4, 5, 6, 7].map(watch));
  await page.goto('/', { waitUntil: 'networkidle' });
  const card = page.locator('.react-grid-item[data-widget-type="watcher"]');
  await card.waitFor();
  await card.hover();
  await card.getByRole('button', { name: 'Widget options' }).click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  await expect(page.getByRole('radio', { name: '5', exact: true })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: '8', exact: true }).click();
  await expect(page.getByRole('radio', { name: '8', exact: true })).toHaveAttribute('aria-checked', 'true');
});
