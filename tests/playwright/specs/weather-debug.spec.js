/**
 * Weather widget: the Expressive face on the dashboard.
 *
 * Mocks the weather API, so the card always stands under the same sky, and
 * checks what it says and that nothing on it is ever cut off.
 */

import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const SCREENSHOT_DIR = path.join(process.cwd(), 'tests/playwright/screenshots');

// ── Mock weather ──────────────────────────────────────────────────────────────

const NOW_ISO = new Date().toISOString().slice(0, 16);
const CLEAR = Array(12).fill(0);
const RAIN_AT_THREE = [0, 0, 0, ...Array(9).fill(61)];

/** 28°C that feels like 38°C, by day. `sky` is the WMO code of each coming hour. */
const forecast = (sky) => ({
  latitude: 41.85,
  longitude: -87.65,
  timezone: 'America/Chicago',
  current: {
    time: NOW_ISO,
    interval: 900,
    temperature_2m: 28.4,
    apparent_temperature: 38.1,
    weather_code: sky[0],
    wind_gusts_10m: 15.2,
    precipitation: 0,
    is_day: 1,
  },
  hourly: {
    time: sky.map((_, i) => `${NOW_ISO.slice(0, 11)}${String(i).padStart(2, '0')}:00`),
    precipitation_probability: sky.map((code) => (code >= 51 ? 90 : 0)),
    weather_code: sky,
    wind_gusts_10m: sky.map(() => 15),
  },
});

// ── Helpers ───────────────────────────────────────────────────────────────────

const part = (page, name) => page.getByTestId(`weather-${name}`);

/** The lines of the sentence, with plain spaces. */
const lines = (page) => page.locator('.wthr__line').evaluateAll(
  (all) => all.map((line) => line.textContent.replace(/\s+/g, ' ').trim()),
);

/** Opens the dashboard with one weather widget on it and waits for its sentence. */
async function openWeather(page, { city = 'Chicago', sky = CLEAR, facts = true } = {}) {
  await page.route(/\/weather\/forecast\?/, (route) => route.fulfill({ json: forecast(sky) }));
  await page.route(/\/weather\/air-quality\?/, (route) => route.fulfill({ json: { current: { us_aqi: 42, pm2_5: 10 } } }));

  await page.addInitScript(({ name, shown }) => {
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('language', 'en');
    // Dismiss the Quick Tour, so it does not cover the grid.
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { quickTourSeenVersion: '99.0.0', mode: 'dark' }, version: 0,
    }));
    // A fixed place, so the widget never asks for the location.
    const weather = {
      style: 'expressive', unit: 'metric', showAQI: shown, showSunTimes: shown, location: { name, lat: 41.85, lon: -87.65 },
    };
    localStorage.setItem('widget_instances', JSON.stringify({
      state: { instances: [{ id: 'weather', type: 'weather' }], widgetSettings: { weather } }, version: 0,
    }));
  }, { name: city, shown: facts });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(part(page, 'sentence')).toBeVisible({ timeout: 12000 });
}

// ── Tests ─────────────────────────────────────────────────────────────────────

test.describe('Weather widget: Expressive face', () => {
  test('says the weather in one sentence, all of it in one size', async ({ page }) => {
    await openWeather(page, { sky: RAIN_AT_THREE });
    expect(await lines(page)).toEqual(['28° now', 'in Chicago', 'feels 38°', 'rain in 3 hrs']);

    const sizes = await page.locator('.wthr__line span').evaluateAll((all) => all.map((el) => getComputedStyle(el).fontSize));
    expect(new Set(sizes).size).toBe(1);
  });

  test('leaves out a place without a name', async ({ page }) => {
    await openWeather(page, { city: '' });
    expect((await lines(page)).join(' ')).toMatch(/^28° now feels 38° clear next \d+ hrs$/);
  });

  test('reads out the same in full words', async ({ page }) => {
    await openWeather(page, { sky: RAIN_AT_THREE });
    await expect(page.locator('.wthr .sr-only')).toHaveText(
      '28 degrees Celsius and clear sky now in Chicago. Feels like 38 degrees. Light rain in 3 hours.',
    );
  });

  test('sets sun and air quality on one line', async ({ page }) => {
    await openWeather(page);
    const facts = part(page, 'facts').getByRole('button');
    await expect(facts.first()).toHaveText(/^(Sunrise|Sunset) /);
    await expect(facts.last()).toHaveText('AQI 42');
    const tops = await facts.evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
  });

  test('has no facts line when both settings are off', async ({ page }) => {
    await openWeather(page, { facts: false });
    await expect(part(page, 'sentence')).toBeVisible();
    await expect(part(page, 'facts')).toHaveCount(0);
  });

  for (const city of ['San Fernando del Valle de Catamarca', 'काठमाडौँ', 'सिद्धार्थनगर नगरपालिका']) {
    test(`shows all of ${city} inside the card`, async ({ page }) => {
      await openWeather(page, { city, sky: RAIN_AT_THREE });
      expect((await lines(page)).join(' ')).toContain(`in ${city}`);

      const outside = await page.locator('.react-grid-item').first().evaluate((card) => {
        const frame = card.getBoundingClientRect();
        return [...card.querySelectorAll('.wthr__line, .wthr button')].filter((el) => {
          const words = document.createRange();
          words.selectNodeContents(el);
          const box = words.getBoundingClientRect();
          return box.left < frame.left || box.right > frame.right || box.top < frame.top || box.bottom > frame.bottom;
        }).map((el) => el.textContent);
      });
      expect(outside).toEqual([]);
    });
  }

  test('screenshot: Expressive face', async ({ page }) => {
    await openWeather(page, { sky: RAIN_AT_THREE });
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    await page.locator('.react-grid-item').first().screenshot({ path: path.join(SCREENSHOT_DIR, 'weather-expressive.png') });
  });
});
