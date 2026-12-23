/**
 * The Quick Tour dialog keeps one size and one place on every step, so Next
 * stays under the cursor and on screen. What the steps do is covered by
 * tests/unit/QuickTour/tour.test.jsx, which cannot measure layout.
 */

import { test, expect } from '@playwright/test';

const BUTTONS = ['Next: Date', 'Next: Widgets', 'Next: Profiles', 'Next: Moving around', 'Next: More', 'Finish'];

const WINDOWS = {
  'a laptop window': { width: 1280, height: 800 },
  'a short window (the same laptop at 200% zoom)': { width: 640, height: 400 },
  'a phone': { width: 375, height: 667 },
};

/** Layout boxes: animations and sub-pixel noise do not count. */
const layoutOf = (dialog) =>
  dialog.evaluate((el) => {
    const column = el.querySelector('.qt2-step');
    return {
      dialog: [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight],
      column: [column.offsetLeft, column.offsetWidth],
    };
  });

for (const [name, viewport] of Object.entries(WINDOWS)) {
  test(`the tour keeps its size and its buttons in ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/', { waitUntil: 'networkidle' });

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 15000 });
    const first = await layoutOf(dialog);

    for (const label of BUTTONS) {
      const button = dialog.getByRole('button', { name: label });
      await expect(button).toBeInViewport({ ratio: 1 });
      expect(await layoutOf(dialog), `size at "${label}"`).toEqual(first);
      // The tour ignores clicks until the step has settled.
      await expect(dialog.locator('.qt2-body')).toHaveClass('qt2-body');
      await button.click();
    }

    await expect(dialog).toHaveCount(0);
  });
}
