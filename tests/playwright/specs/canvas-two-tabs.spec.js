/**
 * Two open tabs share the layout through `storage` events. Two of them arriving
 * before the grid has answered the first used to set the grid and its parent off
 * swapping layouts forever, which froze the tab.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test('two layouts from another tab in a row settle', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('widget_instances', JSON.stringify({ state: { instances: [{ id: 'clock', type: 'clock' }, { id: 'calendar', type: 'calendar' }], widgetSettings: {} }, version: 0 }));
    localStorage.setItem('widget_grid_layouts', JSON.stringify({ lg: [{ i: 'clock', x: 0, y: 0, w: 2, h: 4 }, { i: 'calendar', x: 8, y: 0, w: 3, h: 4 }] }));
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { quickTourSeenVersion: '5.3.0', whatsNewSeenVersion: '5.3.0' }, version: 6 }));
  });
  await page.goto('/');
  await page.locator('.react-grid-item').nth(1).waitFor();
  await page.waitForTimeout(800);

  const writes = await page.evaluate(async () => {
    const KEY = 'widget_grid_layouts';
    const at = (x) => {
      const saved = JSON.parse(localStorage.getItem(KEY));
      return JSON.stringify({ ...saved, lg: saved.lg.map((l) => (l.i === 'clock' ? { ...l, x } : l)) });
    };
    const first = at(2);
    const second = at(4);
    let count = 0;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function counted(key, value) {
      if (key === KEY) count += 1;
      return set.call(this, key, value);
    };
    const send = (value) => {
      set.call(localStorage, KEY, value);
      window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: value }));
    };
    send(first);
    await new Promise((r) => queueMicrotask(r));
    send(second);
    await new Promise((r) => setTimeout(r, 1000));
    count = 0;
    await new Promise((r) => setTimeout(r, 1000));
    return count;
  });
  expect(writes).toBe(0);
});
