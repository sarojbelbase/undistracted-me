/** A hidden tab has no Spotify timer and asks again when it is shown. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const api = vi.hoisted(() => ({
  getCurrentPlayback: vi.fn(async () => null),
  isSpotifyConnected: vi.fn(() => true),
  setPlayPause: vi.fn(), skipNext: vi.fn(), skipPrev: vi.fn(),
}));
vi.mock('../../../app/widgets/media/utils', () => api);

import { useSpotify } from '../../../app/widgets/media/hooks/useSpotify';

const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
const hide = (hidden) => act(async () => {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  document.dispatchEvent(new Event('visibilitychange'));
});

beforeEach(() => { vi.useFakeTimers(); api.getCurrentPlayback.mockClear(); });
afterEach(() => { delete document.hidden; vi.useRealTimers(); });

describe('useSpotify in a hidden tab', () => {
  it('stops its timer when the tab is hidden and asks at once when shown', async () => {
    const { unmount } = renderHook(() => useSpotify());
    await wait(0);
    expect(api.getCurrentPlayback).toHaveBeenCalledTimes(1);
    await hide(true);
    expect(vi.getTimerCount()).toBe(0);
    await wait(120_000);
    expect(api.getCurrentPlayback).toHaveBeenCalledTimes(1);
    await hide(false);
    await wait(0);
    expect(api.getCurrentPlayback).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
  });

  it('sets no timer in a tab that opens hidden', async () => {
    await hide(true);
    const { unmount } = renderHook(() => useSpotify());
    await wait(60_000);
    expect(vi.getTimerCount()).toBe(0);
    expect(api.getCurrentPlayback).not.toHaveBeenCalled();
    unmount();
  });
});
