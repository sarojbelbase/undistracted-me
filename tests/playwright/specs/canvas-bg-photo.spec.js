/**
 * canvas-bg-photo.spec.js
 *
 * Verifies the canvas Background section (Settings → Appearance). The canvas
 * scope exposes four modes: Plain (accent tint), Motion (animated orb),
 * Photos (curated gallery), and Image link: as segment buttons. Photos and
 * Image link share the curated photo library / URL input that Focus Mode uses,
 * but write to the canvas `canvasBg` store (independent selection).
 */

import { test, expect } from '@playwright/test';

/** Open Settings → Appearance and return the settings dialog locator. */
async function openAppearance(page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Appearance' }).click();
  return page.getByRole('dialog', { name: 'Settings', exact: true });
}

/** Read the persisted canvasBg from the settings store. */
async function readCanvasBg(page) {
  return page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('undistracted_settings') || '{}');
    return s?.state?.canvasBg;
  });
}

test.describe('Canvas Background', () => {
  test.beforeEach(async ({ page }) => {
    // Dismiss the Quick Tour (it overlays z-9999 and intercepts clicks) AND reset
    // canvasBg to a known state (solid). Both must live in the init script so
    // they survive every navigation/reload without clobbering each other.
    await page.addInitScript(() => {
      const prev = JSON.parse(localStorage.getItem('undistracted_settings') || '{}');
      localStorage.setItem('undistracted_settings', JSON.stringify({
        ...prev,
        state: {
          ...(prev.state || {}),
          quickTourSeenVersion: '5.0.0',
          canvasBg: { type: 'solid', orbId: null, url: null },
        },
      }));
    });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('shows all four background options', async ({ page }) => {
    const dialog = await openAppearance(page);
    await expect(dialog.getByText('Background', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: 'Plain' })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: 'Motion' })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: 'Photos' })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: 'Image link' })).toBeVisible();
  });

  test('defaults to Plain selection', async ({ page }) => {
    const dialog = await openAppearance(page);
    const bg = await readCanvasBg(page);
    expect(bg?.type).toBe('solid');
  });

  test('selecting Motion persists to the store', async ({ page }) => {
    const dialog = await openAppearance(page);
    await dialog.getByRole('radio', { name: 'Motion' }).click();
    const bg = await readCanvasBg(page);
    expect(bg?.type).toBe('orb');
  });

  test('selecting Plain persists to the store (switch back from Motion)', async ({ page }) => {
    const dialog = await openAppearance(page);
    await dialog.getByRole('radio', { name: 'Motion' }).click();
    await dialog.getByRole('radio', { name: 'Plain' }).click();
    const bg = await readCanvasBg(page);
    expect(bg?.type).toBe('solid');
  });

  test('Photos opens the gallery, and the background changes with the photo you pick', async ({ page }) => {
    await page.route('**/photos/curated*', (route) => route.fulfill({
      status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify([{ id: 'a', regular: 'https://media.undistracted.me/a.jpg', thumb: 'https://media.undistracted.me/a.webp' }]),
    }));
    const dialog = await openAppearance(page);
    await dialog.getByRole('radio', { name: 'Photos' }).click();
    expect((await readCanvasBg(page))?.type).toBe('solid');
    await dialog.getByRole('button', { name: 'Photo 1' }).click();
    expect(await readCanvasBg(page)).toMatchObject({ type: 'photo', photoId: 'a', url: 'https://media.undistracted.me/a.jpg' });
    await dialog.getByRole('button', { name: 'Default photo' }).click();
    expect((await readCanvasBg(page))?.type).toBe('default');
  });

  test('selecting Image link shows the input and applies a valid link', async ({ page }) => {
    const dialog = await openAppearance(page);
    await dialog.getByRole('radio', { name: 'Image link' }).click();
    const input = dialog.getByRole('textbox', { name: 'Image link' });
    await expect(input).toBeVisible();
    await input.fill('https://example.com/photo.jpg');
    await dialog.getByRole('button', { name: 'Use this image' }).click();
    const bg = await readCanvasBg(page);
    expect(bg?.type).toBe('custom');
    expect(bg?.url).toBe('https://example.com/photo.jpg');
  });

  test('refuses an http link', async ({ page }) => {
    const dialog = await openAppearance(page);
    await dialog.getByRole('radio', { name: 'Image link' }).click();
    await dialog.getByRole('textbox', { name: 'Image link' }).fill('http://example.com/photo.jpg');
    await expect(dialog.getByText('Start with https://')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Use this image' })).toBeDisabled();
    const bg = await readCanvasBg(page);
    expect(bg?.url ?? null).toBeNull();
  });
});
