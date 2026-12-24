/**
 * Unit tests for FocusMode hooks: useFocusWeather, useFocusStocks,
 * useCenterOnDark, useFocusTimezones.
 *
 * External dependencies (weather/stock fetch, Zustand store) are all
 * vi.mock()-ed so tests run in pure JS without network or extension APIs.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

// ─── Module mocks (hoisted before imports by Vitest) ─────────────────────────

vi.mock('../../../app/widgets/weather/utils.jsx', () => ({
  API_KEY: 'test-key',
  fetchOpenMeteo: vi.fn(),
  parseWeather: vi.fn(),
}));

vi.mock('../../../app/widgets/stock/utils', () => ({
  fetchChart: vi.fn(),
  DEFAULT_SYMBOLS: [],
  displaySymbol: vi.fn(v => v),
  searchInternational: vi.fn(() => Promise.resolve([])),
  INTL_PREFIX: 'INTL:',
}));

vi.mock('../../../app/store', () => ({
  useWidgetInstancesStore: vi.fn(),
}));

vi.mock('../../../app/store/useLocationStore', () => ({
  useLocationStore: vi.fn(),
}));

// useFocusWeather delegates to the shared useWeather hook.
vi.mock('../../../app/hooks/useWeather', () => ({
  useWeather: vi.fn(),
}));

// useFocusStocks re-exports useStocks, which depends on the shared DataHub.
vi.mock('../../../app/hooks/useDataHub', () => ({
  useDataHub: vi.fn(),
}));

// Prevent heavy spotify utils import chain from loading
vi.mock('../../../app/widgets/spotify/utils', () => ({
  getCurrentPlayback: vi.fn(),
  isSpotifyConnected: vi.fn(() => false),
  setPlayPause: vi.fn(),
  skipNext: vi.fn(),
  skipPrev: vi.fn(),
}));

// ─── Import mocked modules so we can configure their behaviour per-test ───────

import {
  fetchOpenMeteo,
  parseWeather,
} from '../../../app/widgets/weather/utils.jsx';

import { fetchChart } from '../../../app/widgets/stock/utils';

import { useWidgetInstancesStore } from '../../../app/store';
import { useLocationStore } from '../../../app/store/useLocationStore';
import { useWeather } from '../../../app/hooks/useWeather';
import { useDataHub } from '../../../app/hooks/useDataHub';

// ─── Import hooks under test ──────────────────────────────────────────────────

import {
  useFocusWeather,
  useFocusStocks,
  useCenterOnDark,
  useFocusTimezones,
} from '../../../app/components/FocusMode/hooks.js';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const FAKE_WEATHER = { temp: 22, description: 'Sunny', icon: '01d', unit: 'metric' };

/**
 * Configure the useWidgetInstancesStore mock to work with selector calls.
 * The hooks call: useWidgetInstancesStore(s => { ... s.instances ... s.widgetSettings ... })
 * So we need mockImplementation to invoke the selector with a fake state object.
 */
function mockStore(instances = [], widgetSettings = {}) {
  useWidgetInstancesStore.mockImplementation((selector) =>
    selector({ instances, widgetSettings })
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// useFocusWeather
// ═════════════════════════════════════════════════════════════════════════════

// NOTE: no vi.useFakeTimers() in useFocusWeather/useFocusStocks: fake timers
// break waitFor()'s internal setTimeout polling. We test setInterval via spy.
describe('useFocusWeather', () => {
  const mockLocation = (lat, lon, source) => {
    useLocationStore.mockImplementation((selector) =>
      selector({ lat, lon, source })
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // Default store state: no instances, no settings → weatherSettings = null
    mockStore([], {});
    // Default: no geolocation yet, default source
    mockLocation(null, null, 'default');
    useWeather.mockReturnValue({ weather: null });
  });

  it('returns null when useWeather has no weather', () => {
    const { result } = renderHook(() => useFocusWeather());
    expect(result.current).toBeNull();
  });

  it('returns weather (with unit) when useWeather resolves weather', () => {
    useWeather.mockReturnValue({ weather: FAKE_WEATHER });
    const { result } = renderHook(() => useFocusWeather());
    expect(result.current).toEqual({ ...FAKE_WEATHER, unit: 'metric' });
  });

  it('passes location from Zustand widgetSettings (weather widget) to useWeather', () => {
    mockStore(
      [{ type: 'weather', id: 'weather' }],
      { weather: { location: { lat: 27.7, lon: 85.3 }, unit: 'imperial' } }
    );
    renderHook(() => useFocusWeather());
    expect(useWeather).toHaveBeenCalledWith({
      lat: 27.7, lon: 85.3, unit: 'imperial', cityName: '',
    });
  });

  it('passes instance-id-scoped widgetSettings location when instance id differs', () => {
    const instanceId = 'wid-uuid-001';
    mockStore(
      [{ type: 'weather', id: instanceId }],
      { [instanceId]: { location: { lat: 51.5, lon: -0.1 }, unit: 'metric' } }
    );
    renderHook(() => useFocusWeather());
    expect(useWeather).toHaveBeenCalledWith({
      lat: 51.5, lon: -0.1, unit: 'metric', cityName: '',
    });
  });

  it('falls back to location-store coords when no manual location and source is not default', () => {
    mockLocation(40.7128, -74.006, 'browser');
    renderHook(() => useFocusWeather());
    expect(useWeather).toHaveBeenCalledWith({
      lat: 40.7128, lon: -74.006, unit: 'metric', cityName: '',
    });
  });

  it('passes null coords when no manual location and default geo source', () => {
    renderHook(() => useFocusWeather());
    expect(useWeather).toHaveBeenCalledWith({
      lat: null, lon: null, unit: 'metric', cityName: '',
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// useFocusStocks
// ═════════════════════════════════════════════════════════════════════════════

describe('useFocusStocks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: no stock instances in store → symbols = []
    mockStore([], {});
    useDataHub.mockReturnValue({ data: [], updatedAt: null, meta: {}, hydrated: true, write: vi.fn() });
    fetchChart.mockResolvedValue({ close: 150 });
  });

  it('returns [] when no stock symbols are configured', () => {
    const { result } = renderHook(() => useFocusStocks());
    expect(result.current.stocks).toEqual([]);
    expect(fetchChart).not.toHaveBeenCalled();
  });

  it('returns placeholder entries (data: null) for configured symbols', () => {
    mockStore(
      [{ type: 'stock', id: 'stock' }],
      { stock: { symbols: ['AAPL', 'GOOGL'] } }
    );
    const { result } = renderHook(() => useFocusStocks());
    expect(result.current.stocks).toEqual([
      { sym: 'AAPL', data: null },
      { sym: 'GOOGL', data: null },
    ]);
  });

  it('fetches each configured symbol via fetchChart', async () => {
    mockStore(
      [{ type: 'stock', id: 'stock' }],
      { stock: { symbols: ['AAPL', 'GOOGL'] } }
    );
    renderHook(() => useFocusStocks());
    await waitFor(() => expect(fetchChart).toHaveBeenCalledWith('AAPL'), { timeout: 3000 });
    expect(fetchChart).toHaveBeenCalledWith('GOOGL');
  });

  it('reads symbols from instance-id-scoped widgetSettings when instance id differs', () => {
    const instanceId = 'stock-uuid-001';
    mockStore(
      [{ type: 'stock', id: instanceId }],
      { [instanceId]: { symbols: ['TSLA'] } }
    );
    const { result } = renderHook(() => useFocusStocks());
    expect(result.current.stocks).toEqual([{ sym: 'TSLA', data: null }]);
  });

  it('does NOT set up a polling interval (refresh is SW-driven)', () => {
    mockStore(
      [{ type: 'stock', id: 'stock' }],
      { stock: { symbols: ['AAPL'] } }
    );
    const spy = vi.spyOn(global, 'setInterval');
    const { unmount } = renderHook(() => useFocusStocks());
    expect(spy.mock.calls.find((c) => c[1] === 5 * 60_000)).toBeUndefined();
    unmount();
    spy.mockRestore();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// useCenterOnDark
// ═════════════════════════════════════════════════════════════════════════════

describe('useCenterOnDark', () => {
  const BRIGHT = { url: 'https://example.com/a.jpg', src: 'blob:a', thumb: 'https://example.com/a.webp' };
  const asked = [];
  let level;

  beforeEach(() => {
    localStorage.clear();
    asked.length = 0;
    level = 255;
    vi.stubGlobal('Image', class {
      naturalWidth = 320;
      naturalHeight = 200;
      set src(value) {
        if (!value) return;
        asked.push(value);
        this.onload?.();
      }
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
      drawImage: () => {},
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(level) }),
    }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps white text on our own dark picture and while nothing is shown', () => {
    const dark = { clock: true, search: true, greet: true };
    expect(renderHook(() => useCenterOnDark(null)).result.current).toEqual(dark);
    expect(renderHook(() => useCenterOnDark({ url: '/bg.webp', src: '/bg.webp', bundled: true })).result.current).toEqual(dark);
    expect(asked).toEqual([]);
  });

  it('asks for dark text on a bright photo, from its small copy', () => {
    const { result } = renderHook(() => useCenterOnDark(BRIGHT));
    expect(result.current).toEqual({ clock: false, search: false, greet: false });
    expect(asked).toEqual([BRIGHT.thumb]);
  });

  it('follows a new photo and works each one out only once', () => {
    const { result, rerender, unmount } = renderHook(({ shown }) => useCenterOnDark(shown), { initialProps: { shown: BRIGHT } });
    level = 0;
    rerender({ shown: { url: 'https://example.com/b.jpg', src: 'blob:b' } });
    expect(result.current.clock).toBe(true);
    expect(asked).toEqual([BRIGHT.thumb, 'blob:b']);
    unmount();
    expect(renderHook(() => useCenterOnDark(BRIGHT)).result.current.clock).toBe(false);
    expect(asked).toHaveLength(2);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// useFocusTimezones
// ═════════════════════════════════════════════════════════════════════════════

describe('useFocusTimezones', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    // Default: no widget instances in the store
    mockStore([], {});
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('returns [] when there are no widget instances', () => {
    const { result } = renderHook(() => useFocusTimezones());
    expect(result.current).toEqual([]);
  });

  it('returns [] when instances exist but none is a clock widget', () => {
    mockStore(
      [{ type: 'weather', id: 'w1' }, { type: 'stock', id: 's1' }],
      {}
    );
    const { result } = renderHook(() => useFocusTimezones());
    expect(result.current).toEqual([]);
  });

  it('reads timezone settings from the clock widget\'s Zustand entry', () => {
    const clockId = 'clock-uuid-001';
    const timezones = [
      { label: 'New York', timezone: 'America/New_York' },
      { label: 'London', timezone: 'Europe/London' },
    ];
    mockStore(
      [{ type: 'clock', id: clockId }],
      { [clockId]: { timezones } }
    );

    const { result } = renderHook(() => useFocusTimezones());
    expect(result.current).toEqual(timezones);
  });

  it('returns [] when the clock widget settings are absent from the store', () => {
    mockStore([{ type: 'clock', id: 'clock-no-settings' }], {});
    const { result } = renderHook(() => useFocusTimezones());
    expect(result.current).toEqual([]);
  });

  it('returns [] when clock settings has no timezones array', () => {
    const clockId = 'clock-uuid-002';
    mockStore(
      [{ type: 'clock', id: clockId }],
      { [clockId]: { format: '12h' } }
    );
    const { result } = renderHook(() => useFocusTimezones());
    expect(result.current).toEqual([]);
  });
});
