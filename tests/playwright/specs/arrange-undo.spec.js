/**
 * Removing a widget from its menu offers Undo, which brings it back exactly where
 * it was (same position, same settings). And Escape leaves arrange mode however
 * soon it is pressed.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test('remove from the menu, then Undo restores the widget in the same place', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('language', 'en');
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: [{ id: 'clock', type: 'clock' }, { id: 'countdown', type: 'countdown' }], widgetSettings: {} },
      version: 0,
    }));
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { quickTourSeenVersion: '5.3.0', whatsNewSeenVersion: '5.3.0' },
      version: 0,
    }));
    if (!sessionStorage.getItem('__seeded_layout')) {
      sessionStorage.setItem('__seeded_layout', '1');
      localStorage.setItem('widget_grid_layouts', JSON.stringify({ lg: [
        { i: 'clock', x: 0, y: 20, w: 8, h: 8 },
        { i: 'countdown', x: 20, y: 0, w: 7, h: 8 },
      ] }));
    }
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  await page.waitForTimeout(800);

  const clock = page.locator('.react-grid-item[data-widget-type="clock"]');
  const before = await clock.boundingBox();

  await clock.hover();
  await clock.getByRole('button', { name: 'Widget options' }).click();
  const remove = page.getByRole('menuitem', { name: 'Remove widget' });
  await remove.click();
  await page.locator('.um-menu__item', { hasText: /remove|sure|confirm/i }).last().click();
  await expect(clock).toHaveCount(0);
  await expect(page.getByText('Clock removed.')).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(clock).toHaveCount(1);
  await page.waitForTimeout(400);
  const after = await clock.boundingBox();
  expect(Math.abs(after.x - before.x)).toBeLessThan(2);
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
});

test('Escape pressed the moment arrange mode starts still leaves it', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: {} },
      version: 0,
    }));
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { quickTourSeenVersion: '5.3.0', whatsNewSeenVersion: '5.3.0' },
      version: 0,
    }));
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });

  const started = await page.evaluate(async () => {
    document.querySelector('[data-arrange-toggle]').click();
    // One turn for the render and none for a paint, as with two quick keys.
    await new Promise((done) => setTimeout(done, 0));
    const arranging = !!document.querySelector('.react-grid-item.widget-arranging');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return arranging;
  });

  expect(started).toBe(true);
  await expect(page.locator('.react-grid-item.widget-arranging')).toHaveCount(0);
});
