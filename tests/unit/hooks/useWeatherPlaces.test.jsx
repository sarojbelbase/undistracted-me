/** Two weather widgets must not ask for each other's place, and old data is loaded again. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';

const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });
const CITY_A = { lat: 27.7172, lon: 85.324, cityName: 'A' };
const CITY_B = { lat: 51.5072, lon: -0.1276, cityName: 'B' };
const HOUR = 3_600_000;

const forecast = (temperature) => ({
  current: { temperature_2m: temperature, apparent_temperature: temperature, weather_code: 0, is_day: 1, precipitation: 0, wind_gusts_10m: 1 },
  hourly: { weather_code: [0, 0, 0], precipitation_probability: [0, 0, 0] },
});

/** A new tab: fresh modules, so only what was saved is left. */
async function newTab() {
  cleanup();
  await sleep(150); // the hub saves after 100 ms
  vi.resetModules();
  const fetch = vi.fn(async (url) => {
    const at = new URL(url);
    const here = at.searchParams.get('latitude') === '27.72';
    await sleep(here ? 10 : 30);
    const body = at.pathname.endsWith('air-quality') ? { current: { us_aqi: 10, pm2_5: 1 } } : forecast(here ? 20 : 8);
    return new Response(JSON.stringify(body), { status: 200 });
  });
  vi.stubGlobal('fetch', fetch);
  const hub = await import('../../../app/data/dataHub');
  const { useWeather } = await import('../../../app/hooks/useWeather');
  const mount = (place) => renderHook(() => useWeather({ ...place, full: true })).result;
  return { hub, fetch, mount };
}
const degrees = (widget) => widget.current.weather?.temperature;

beforeEach(() => localStorage.clear());
afterEach(async () => {
  cleanup();
  await sleep(150);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('two weather widgets', () => {
  it('asks once for each place (forecast and air)', async () => {
    const tab = await newTab();
    const a = tab.mount(CITY_A);
    const b = tab.mount(CITY_B);
    await sleep(500);
    expect(tab.fetch).toHaveBeenCalledTimes(4);
    expect([degrees(a), degrees(b)]).toEqual([20, 8]);
  });

  it('shows both in the next tab without asking', async () => {
    const first = await newTab();
    first.mount(CITY_A);
    first.mount(CITY_B);
    await sleep(300);
    const tab = await newTab();
    const a = tab.mount(CITY_A);
    const b = tab.mount(CITY_B);
    await sleep(300);
    expect(tab.fetch).not.toHaveBeenCalled();
    expect([degrees(a), degrees(b)]).toEqual([20, 8]);
  });

  it('does not loop when storage is full', async () => {
    const set = localStorage.setItem.bind(localStorage);
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === 'weather_cache_v1') throw new Error('QuotaExceededError');
      set(key, value);
    });
    const tab = await newTab();
    tab.mount(CITY_A);
    tab.mount(CITY_B);
    await sleep(600);
    expect(tab.fetch).toHaveBeenCalledTimes(4);
  });

  it('reads the single place an older version saved', async () => {
    localStorage.setItem('weather_cache_v1', JSON.stringify({
      weather: { temperature: 3, code: 0 }, forecast: null, aqi: null,
      locationKey: '27.72,85.32', unit: 'metric', ts: Date.now(),
    }));
    const tab = await newTab();
    const a = tab.mount(CITY_A);
    await sleep(100);
    expect(degrees(a)).toBe(3);
    expect(tab.fetch).not.toHaveBeenCalled();
  });
});

describe('the forecast in the hub', () => {
  const save = (updatedAt) => localStorage.setItem('um_datahub', JSON.stringify({
    weather: { data: forecast(1), aqiData: null, lat: CITY_A.lat, lon: CITY_A.lon, updatedAt },
  }));

  it('is used as it is while it is fresh and keeps its own time', async () => {
    const at = Date.now() - 10 * 60_000;
    save(at);
    const tab = await newTab();
    const a = tab.mount(CITY_A);
    await sleep(200);
    expect(tab.fetch).not.toHaveBeenCalled();
    expect(a.current.updatedAt).toBe(at);
    const next = await newTab();
    const again = next.mount(CITY_A);
    await sleep(200);
    expect(again.current.updatedAt).toBe(at);
  });

  it('is shown and then loaded again when it is old', async () => {
    save(Date.now() - 2 * HOUR);
    const tab = await newTab();
    const a = tab.mount(CITY_A);
    await sleep(300);
    expect(tab.fetch).toHaveBeenCalledTimes(2);
    expect(degrees(a)).toBe(20);
  });

  it('stays on screen, not as loading, while it is loaded again', async () => {
    save(Date.now() - 2 * HOUR);
    const tab = await newTab();
    tab.fetch.mockImplementation(() => new Promise(() => {}));
    const a = tab.mount(CITY_A);
    await sleep(200);
    expect(tab.fetch).toHaveBeenCalledTimes(2);
    expect(degrees(a)).toBe(1);
    expect(a.current.loading).toBe(false);
  });
});
