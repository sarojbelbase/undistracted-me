/** Spotify is asked less often while nothing changes. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const api = vi.hoisted(() => ({
  getCurrentPlayback: vi.fn(),
  isSpotifyConnected: vi.fn(() => true),
  extractAlbumColor: vi.fn(async () => null),
  setPlayPause: vi.fn(), skipNext: vi.fn(), skipPrev: vi.fn(),
}));
vi.mock('../../../app/widgets/media/utils', () => api);

const { useSpotifyPlayback } = await import('../../../app/widgets/media/hooks/useSpotifyPlayback');
const { spotifyPollDelay } = await import('../../../app/widgets/media/hooks/mediaHelpers');

const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  api.getCurrentPlayback.mockReset();
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
});

afterEach(() => {
  delete document.visibilityState;
  vi.useRealTimers();
});

describe('spotifyPollDelay', () => {
  it('follows a playing song to its end', () => {
    const song = { isPlaying: true, durationMs: 200_000, progressMs: 0 };
    expect(spotifyPollDelay(song, 0)).toBe(15_000);
    expect(spotifyPollDelay({ ...song, progressMs: 196_000 }, 0)).toBe(4_500);
    expect(spotifyPollDelay({ ...song, progressMs: 200_000 }, 0)).toBe(2_000);
  });
});

describe('useSpotifyPlayback polling', () => {
  it('drops to once a minute after three empty answers', async () => {
    api.getCurrentPlayback.mockResolvedValue(null);
    const { unmount } = renderHook(() => useSpotifyPlayback(true, () => {}));
    await wait(10_000);
    expect(api.getCurrentPlayback).toHaveBeenCalledTimes(3);
    await wait(59_000);
    expect(api.getCurrentPlayback).toHaveBeenCalledTimes(3);
    await wait(1_000);
    expect(api.getCurrentPlayback).toHaveBeenCalledTimes(4);
    unmount();
    await wait(120_000);
    expect(api.getCurrentPlayback).toHaveBeenCalledTimes(4);
  });
});
