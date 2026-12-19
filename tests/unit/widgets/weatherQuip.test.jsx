import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const loads = vi.hoisted(() => ({ n: 0 }));
vi.mock('../../../app/data/weatherQuips', async (importOriginal) => {
  loads.n += 1;
  return importOriginal();
});

import {
  useWeatherQuip,
  quipSignature,
  WEATHER_QUIP_CACHE_KEY,
} from '../../../app/widgets/weather/useWeatherQuip';

const weather = { code: 0, temperature: 24, feelsLike: 24, isDay: true };
const forecast = { type: 'persist', code: 0, hours: 3 };

describe('useWeatherQuip', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns an empty quip and imports nothing without weather', async () => {
    const { result } = renderHook(() => useWeatherQuip(null, null, {}));
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current).toBe('');
    expect(loads.n).toBe(0);
  });

  it('reads a cached quip for the same hour and weather without importing', () => {
    const sig = quipSignature(forecast, weather, { windGust: 0 });
    localStorage.setItem(WEATHER_QUIP_CACHE_KEY, JSON.stringify({ sig, quip: 'cached quip' }));
    const { result } = renderHook(() => useWeatherQuip(forecast, weather, { windGust: 0 }));
    expect(result.current).toBe('cached quip');
    expect(loads.n).toBe(0);
  });

  it('loads the banks on a miss and caches the same quip getWeatherQuip gives', async () => {
    const { getWeatherQuip } = await vi.importActual('../../../app/data/weatherQuips');
    const expected = getWeatherQuip(forecast, weather, { windGust: 0 });
    const { result } = renderHook(() => useWeatherQuip(forecast, weather, { windGust: 0 }));
    await waitFor(() => expect(result.current).toBe(expected));
    const stored = JSON.parse(localStorage.getItem(WEATHER_QUIP_CACHE_KEY));
    expect(stored).toEqual({ sig: quipSignature(forecast, weather, { windGust: 0 }), quip: expected });
  });

  it('changes signature when the weather or the hour changes', () => {
    const at = new Date(2026, 11, 19, 9, 5);
    const base = quipSignature(forecast, weather, {}, at);
    expect(quipSignature(forecast, { ...weather, code: 61 }, {}, at)).not.toBe(base);
    expect(quipSignature(forecast, weather, { windGust: 50 }, at)).not.toBe(base);
    expect(quipSignature(forecast, weather, {}, new Date(2026, 11, 19, 10, 5))).not.toBe(base);
    expect(quipSignature(forecast, weather, {}, new Date(2026, 11, 19, 9, 55))).toBe(base);
  });
});
