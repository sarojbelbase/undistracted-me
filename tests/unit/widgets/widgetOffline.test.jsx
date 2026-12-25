/** What the joke, weather and Spotify loaders do without internet. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const net = vi.hoisted(() => ({ online: false }));
const hub = vi.hoisted(() => ({ joke: null, updatedAt: 0, write: () => {} }));
const api = vi.hoisted(() => ({ netFetch: vi.fn(), playback: vi.fn(), openMeteo: vi.fn() }));

vi.mock('../../../app/hooks/useOnline', () => ({ useOnline: () => net.online }));
vi.mock('../../../app/utilities/online', () => ({ netFetch: api.netFetch }));
vi.mock('../../../app/hooks/useDataHub', () => ({
  useDataHub: (name) => (name === 'joke'
    ? { data: hub.joke, updatedAt: hub.updatedAt, hydrated: true, write: hub.write }
    : { data: null, entry: null, hydrated: true, write: hub.write }),
}));
vi.mock('../../../app/widgets/media/utils', () => ({
  getCurrentPlayback: api.playback, isSpotifyConnected: () => true, extractAlbumColor: vi.fn(),
  setPlayPause: vi.fn(), skipNext: vi.fn(), skipPrev: vi.fn(),
}));
vi.mock('../../../app/widgets/weather/utils.jsx', () => ({
  fetchOpenMeteo: api.openMeteo, fetchAQI: api.openMeteo, parseWeather: vi.fn(), parseForecast: vi.fn(), parseAQI: vi.fn(),
  writeWeatherCache: vi.fn(), hasWeather: (weather) => weather?.temperature != null,
  readWeatherCache: () => ({ weather: { temperature: 17 }, fresh: false, at: 1000 }),
}));

import { useDailyJoke } from '../../../app/widgets/dailys/useDailyJoke';
import { useWeather } from '../../../app/hooks/useWeather';
import { useSpotifyPlayback } from '../../../app/widgets/media/hooks/useSpotifyPlayback';

beforeEach(() => {
  vi.clearAllMocks();
  hub.joke = null;
  net.online = false;
  api.playback.mockResolvedValue(null);
});

describe('without internet', () => {
  it('reads the last saved joke and says how old it is', () => {
    hub.joke = { date: '2000-01-01', joke: 'An old one.' };
    hub.updatedAt = 5000;
    const { result } = renderHook(() => useDailyJoke());
    expect(result.current).toMatchObject({ joke: 'An old one.', offline: true, savedAt: 5000, loading: false });
    expect(api.netFetch).not.toHaveBeenCalled();
  });

  it('keeps the saved weather and its age', async () => {
    const { result } = renderHook(() => useWeather({ lat: 27.7, lon: 85.3 }));
    await waitFor(() => expect(result.current.weather?.temperature).toBe(17));
    expect(result.current).toMatchObject({ updatedAt: 1000, loading: false, error: null });
    expect(api.openMeteo).not.toHaveBeenCalled();
  });

  it('does not ask Spotify what is playing', () => {
    renderHook(() => useSpotifyPlayback(true, vi.fn()));
    expect(api.playback).not.toHaveBeenCalled();
  });

  it('asks Spotify once the internet is there', async () => {
    net.online = true;
    const { unmount } = renderHook(() => useSpotifyPlayback(true, vi.fn()));
    await waitFor(() => expect(api.playback).toHaveBeenCalled());
    unmount();
  });
});
