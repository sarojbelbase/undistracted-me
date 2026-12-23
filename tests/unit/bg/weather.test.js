/**
 * The half-hourly weather refresh: the alarm wakes a worker that no page has
 * told where the user is.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

afterEach(() => vi.unstubAllGlobals());

/** Fire the alarm on a fresh worker and return the URLs it asked for. */
async function refresh(mock) {
  await loadWorker(mock);
  const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ current: { temperature_2m: 9 } }) }));
  vi.stubGlobal('fetch', fetch);
  mock.fireAlarm('UM_PREFETCH');
  await settle(30);
  await new Promise((resolve) => setTimeout(resolve, 150)); // the hub's write is debounced
  return fetch.mock.calls.map(([url]) => String(url));
}

describe('weather pre-fetch', () => {
  const saved = () => ({ um_datahub: { weather: { data: {}, updatedAt: 1, lat: 27.7, lon: 85.3 } } });

  it('uses the place of the saved forecast while the notch shows the weather', async () => {
    const mock = createChromeMock({ local: { ...saved(), notch_settings: { enabled: true, modules: ['weather'] } } });

    const urls = await refresh(mock);

    expect(urls.some((u) => u.includes('latitude=27.7') && u.includes('longitude=85.3'))).toBe(true);
    expect(mock.local.um_datahub.weather.data.current.temperature_2m).toBe(9);
  });

  it('sends no place while nothing is going to show the forecast', async () => {
    expect(await refresh(createChromeMock({ local: saved() }))).toEqual([]);
    for (const notch_settings of [{ enabled: false, modules: ['weather'] }, { enabled: true, modules: ['tasks'] }]) {
      expect(await refresh(createChromeMock({ local: { ...saved(), notch_settings } }))).toEqual([]);
    }
  });

  it('asks for nothing while the place is unknown', async () => {
    expect(await refresh(createChromeMock())).toEqual([]);
  });
});
