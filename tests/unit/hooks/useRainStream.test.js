/**
 * The rain sound asks the API for its address only when someone plays it.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useRainStream } from '../../../app/hooks/useRainStream';

const URL = 'https://cdn.example/rain.ogg';
let fetch;
let play;

beforeEach(() => {
  localStorage.clear();
  fetch = vi.fn(async () => ({ ok: true, json: async () => ({ url: URL }) }));
  vi.stubGlobal('fetch', fetch);
  play = vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockResolvedValue();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function mount() {
  const view = renderHook(() => useRainStream(1));
  const audio = document.createElement('audio');
  act(() => view.result.current.audioRef(audio));
  return { ...view, audio };
}

describe('useRainStream', () => {
  it('asks for nothing until the rain is played', async () => {
    localStorage.setItem('rain_audio_url', URL); // saved long ago: stale
    mount();
    await act(async () => {});

    expect(fetch).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
  });

  it('fetches the address on the first play', async () => {
    const { result, audio } = mount();
    await act(async () => result.current.toggle());

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(audio.src).toBe(URL);
    expect(play).toHaveBeenCalledTimes(1);
    expect(result.current.isPlaying).toBe(true);
  });

  it('plays a fresh saved address without the API', async () => {
    localStorage.setItem('rain_audio_url', URL);
    localStorage.setItem('rain_audio_url_at', String(Date.now()));
    const { result, audio } = mount();
    await act(async () => result.current.play());

    expect(fetch).not.toHaveBeenCalled();
    expect(audio.src).toBe(URL);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('stays quiet when paused before the address arrives', async () => {
    const { result } = mount();
    await act(async () => {
      result.current.play();
      result.current.pause();
    });

    expect(play).not.toHaveBeenCalled();
  });
});

describe('a saved rain address that has died', () => {
  it('plays the new one without a second press', async () => {
    localStorage.setItem('rain_audio_url', 'https://cdn.example/old.ogg');
    play.mockRejectedValueOnce(new Error('NotSupportedError'));
    const { result, audio } = mount();

    await act(async () => result.current.play());
    await act(async () => {});

    expect(audio.src).toBe(URL);
    expect(play).toHaveBeenCalledTimes(2);
    expect(result.current.isPlaying).toBe(true);
  });
});
