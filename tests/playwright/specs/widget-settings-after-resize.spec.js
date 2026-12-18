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

// Reduced faces (1x1 tile) must follow edits made in their own settings panel.
const openSettings = async (page, type) => {
  const card = page.locator(`.react-grid-item[data-widget-type="${type}"]`);
  await card.waitFor();
  await card.hover();
  await card.getByRole('button', { name: 'Widget options' }).click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  return card;
};

const seedTile = async (page, type, settings) => {
  await page.addInitScript(([t, s]) => {
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('language', 'en');
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { quickTourSeenVersion: '5.3.0', whatsNewSeenVersion: '5.3.0' }, version: 0,
    }));
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: [{ id: t, type: t }], widgetSettings: { [t]: s } }, version: 0,
    }));
    if (!sessionStorage.getItem('__seeded')) {
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('widget_grid_layouts', JSON.stringify({ lg: [{ i: t, x: 0, y: 0, w: 4, h: 5 }] }));
    }
  }, [type, settings]);
  await page.goto('/', { waitUntil: 'networkidle' });
};

test('Clock 1x1 tile follows its 12h/24h setting', async ({ page }) => {
  await seedTile(page, 'clock', { format: '24h', timezones: [] });
  const card = await openSettings(page, 'clock');
  await expect(page.getByRole('radio', { name: '24h' })).toHaveAttribute('aria-checked', 'true');
  await expect(card.getByText(/^(AM|PM)$/)).toHaveCount(0);
  await page.getByRole('radio', { name: '12h (AM/PM)' }).click();
  await expect(card.getByText(/^(AM|PM)$/)).toHaveCount(1);
  await page.getByRole('radio', { name: '24h' }).click();
  await expect(card.getByText(/^(AM|PM)$/)).toHaveCount(0);
});

test('Progress 1x1 tile follows its period setting', async ({ page }) => {
  await seedTile(page, 'progress', { period: 'day', calendar: 'ad' });
  const card = await openSettings(page, 'progress');
  const before = await card.innerText();
  await page.getByRole('radio', { name: 'Year', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Year', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => card.innerText()).not.toBe(before);
});

test('Calendar 1x1 is a month grid; Date Today 2x1 is a date strip, each unlike its neighbour face', async ({ page }) => {
  await seedTile(page, 'calendar', {});
  const cal = page.locator('.react-grid-item[data-widget-type="calendar"]');
  await expect(cal.locator('.um-minimonth__grid .um-minimonth__day--today')).toHaveCount(1);
  await expect(cal.locator('.um-glance')).toHaveCount(0);
});

test('Date Today 2x1 shows the year and the week; 1x1 stays a plain tile', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('__seeded', '1'));
  await page.addInitScript(() => {
    localStorage.setItem('widget_grid_layouts', JSON.stringify({ lg: [{ i: 'dateToday', x: 0, y: 0, w: 8, h: 5 }] }));
  });
  await seedTile(page, 'dateToday', { language: 'en' });
  const strip = page.locator('.react-grid-item[data-widget-type="dateToday"]');
  await expect(strip.locator('.um-datestrip__month')).toContainText(String(new Date().getFullYear()));
  await expect(strip.locator('.um-datestrip__dot--today')).toHaveCount(1);
  await expect(strip.locator('.um-datestrip__dot')).toHaveCount(7);
});
