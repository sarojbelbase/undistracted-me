/**
 * useRainStream: single-file ambient audio player
 *
 * Asks /audio/rain for the secure OGG URL on the first play, then sets
 * it as the src on the <audio> element via the returned ref. The browser
 * handles HTTP Range Requests and native caching automatically: no manual
 * fetch needed.
 *
 * The <audio> element is not guaranteed to be stable: the pomodoro widget
 * renders a fresh <audio> node per phase: so this hook re-applies the src
 * whenever the element is swapped out.
 *
 * Usage:
 *   const { toggle, play, pause, isPlaying, audioRef, ready } = useRainStream(FADE_DURATION_MS);
 *   // Place <audio ref={audioRef} loop preload="none" /> in the tree.
 *   // - `toggle` flips based on current isPlaying (good for user buttons).
 *   // - `play`/`pause` are deterministic/idempotent (good for syncing a desired state).
 */

import { useEffect, useRef, useCallback, useState } from "react";
import { API_BASE_URL } from "../constants/env.js";
import { netFetch } from '../utilities/online';

const RAIN_API_URL =
  import.meta.env.VITE_RAIN_API_URL || `${API_BASE_URL}/audio/rain`;
const POS_KEY = "rain_audio_pos";
const URL_CACHE_KEY = "rain_audio_url"; // stale-while-revalidate cache
const URL_CACHE_AT_KEY = "rain_audio_url_at"; // when the cached URL was fetched
// The API serves a static URL, so a cached copy younger than this needs no
// network check on every play (perf audit F13).
const URL_FRESH_MS = 12 * 60 * 60 * 1000;

const isCachedUrlFresh = () => {
  const at = Number(localStorage.getItem(URL_CACHE_AT_KEY) || 0);
  return Date.now() - at < URL_FRESH_MS;
};

/** The CDN address from the API, saved for next time. Null when offline. */
const fetchRainUrl = async () => {
  try {
    const res = await netFetch(RAIN_API_URL);
    if (!res.ok) return null;
    const { url } = await res.json();
    if (!url) return null;
    localStorage.setItem(URL_CACHE_KEY, url);
    localStorage.setItem(URL_CACHE_AT_KEY, String(Date.now()));
    return url;
  } catch {
    return null; // network unavailable
  }
};

export function useRainStream(fadeDurationMs = 3000) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [ready, setReady] = useState(false);   // true once src is set on the element
  const audioRef = useRef(null);
  // State mirror of the mounted <audio> element so the position-persistence
  // effect re-runs when the node is swapped (pomodoro PICK ↔ TIMER branches each
  // mount their own <audio>). Exposed as a callback ref for `ref={audioRef}`.
  const [audioEl, setAudioEl] = useState(null);
  const setAudioRef = useCallback((el) => {
    audioRef.current = el;
    setAudioEl(el);
  }, []);
  const fadeRafRef = useRef(null);
  const endFadeRef = useRef(null); // jumps the running fade to its end
  // Tracks the URL already applied to the <audio> element so a fresh URL from
  // the API revalidation can replace a stale cached URL instead of being ignored.
  const appliedUrlRef = useRef(null);
  // Tracks which DOM element the URL was applied to. The <audio> node can be
  // remounted (the pomodoro widget swaps PICK ↔ TIMER branches, each with its
  // own <audio>), so a fresh node must be re-populated with the same URL.
  const appliedElRef = useRef(null);

  const applyUrl = useCallback((url) => {
    if (!url) return;
    const audio = audioRef.current;
    if (!audio) return;
    // Skip only when this exact URL is already on this exact element. A remounted
    // node (new element, empty src) must be re-populated.
    if (appliedElRef.current === audio && appliedUrlRef.current === url) return;
    appliedElRef.current = audio;
    // Don't interrupt active playback with a URL swap: keep the current
    // stream but remember the fresh URL for the next play session.
    if (audio.src && !audio.paused) {
      appliedUrlRef.current = url;
      return;
    }
    appliedUrlRef.current = url;
    audio.src = url;
    setReady(true);
  }, []);

  // 1. Put the saved address on the element (preload="none": no download).
  //    The API is asked only when someone plays the rain.
  useEffect(() => {
    applyUrl(localStorage.getItem(URL_CACHE_KEY));
  }, [applyUrl]);

  // Re-populate the <audio> src if the element was swapped out on a later render
  // (e.g. the pomodoro widget remounts its <audio> when the phase changes).
  // Deliberately no dependency array: it must run after *every* render to catch
  // a freshly-mounted <audio> node: the swap is driven by the parent's DOM (the
  // pomodoro widget swaps PICK ↔ TIMER branches, each with its own <audio>), not
  // by any hook state we can observe. Idempotent: the appliedElRef guard in
  // applyUrl makes repeated calls a no-op.
  useEffect(() => {
    if (appliedUrlRef.current) applyUrl(appliedUrlRef.current);
  });

  // 2. Restore saved playback position once src is set
  useEffect(() => {
    if (!ready) return;
    const audio = audioRef.current;
    if (!audio) return;
    const saved = parseFloat(localStorage.getItem(POS_KEY) || "0");
    if (saved > 0) {
      const doSeek = () => { audio.currentTime = saved; };
      if (audio.readyState >= 1) doSeek();
      else audio.addEventListener("loadedmetadata", doSeek, { once: true });
    }
    // Throttle position persistence: `timeupdate` fires ~4×/second; writing
    // localStorage at that rate hammers disk (and any `storage` listeners).
    let lastPersist = 0;
    const onTimeUpdate = () => {
      const now = Date.now();
      if (now - lastPersist < 5000) return;
      lastPersist = now;
      localStorage.setItem(POS_KEY, String(audio.currentTime));
    };
    const persistNow = () =>
      localStorage.setItem(POS_KEY, String(audio.currentTime));
    audio.addEventListener("timeupdate", onTimeUpdate);
    // Persist immediately on pause/end (final position) and when the tab hides.
    audio.addEventListener("pause", persistNow);
    audio.addEventListener("ended", persistNow);
    document.addEventListener("visibilitychange", persistNow);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("pause", persistNow);
      audio.removeEventListener("ended", persistNow);
      document.removeEventListener("visibilitychange", persistNow);
    };
  }, [ready, audioEl]);

  // 3. Save position on unmount
  useEffect(() => {
    return () => {
      if (fadeRafRef.current) cancelAnimationFrame(fadeRafRef.current);
      const audio = audioRef.current;
      if (audio) localStorage.setItem(POS_KEY, String(audio.currentTime));
    };
  }, []);

  // 4. Cubic ease-in-out volume crossfade
  const fadeVolume = useCallback(
    (from, to, onDone) => {
      if (fadeRafRef.current) cancelAnimationFrame(fadeRafRef.current);
      const audio = audioRef.current;
      if (!audio) return;
      const end = () => {
        cancelAnimationFrame(fadeRafRef.current);
        fadeRafRef.current = null;
        endFadeRef.current = null;
        audio.volume = to;
        onDone?.();
      };
      // Frames stop in a hidden tab, so a fade would never end there.
      if (document.hidden) {
        end();
        return;
      }
      endFadeRef.current = end;
      const start = performance.now();
      const step = (now) => {
        const t = Math.min((now - start) / fadeDurationMs, 1);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        if (t < 1) {
          audio.volume = Math.max(0, Math.min(1, from + (to - from) * e));
          fadeRafRef.current = requestAnimationFrame(step);
        } else {
          end();
        }
      };
      fadeRafRef.current = requestAnimationFrame(step);
    },
    [fadeDurationMs]
  );

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) endFadeRef.current?.();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // 5. Start: the saved address plays at once, an old one is checked behind it.
  //    With none saved, wait for the API and give up if paused meanwhile.
  const wantedRef = useRef(false);
  const start = useCallback(() => {
    wantedRef.current = true;
    const begin = () => {
      const audio = audioRef.current;
      if (!audio || !wantedRef.current) return Promise.resolve();
      audio.volume = 0;
      return audio.play().then(() => {
        if (!wantedRef.current) return; // paused while it was starting
        setIsPlaying(true);
        fadeVolume(0, 1, null);
      });
    };
    const cached = localStorage.getItem(URL_CACHE_KEY);
    const fresh = cached && isCachedUrlFresh() ? null : fetchRainUrl();
    const playFresh = () => fresh?.then((url) => {
      if (!url) return undefined;
      applyUrl(url);
      return begin();
    });
    if (!cached) {
      playFresh().catch(() => {});
      return;
    }
    applyUrl(cached);
    fresh?.then(applyUrl);
    // A dead old address does not play: play the new one when it arrives.
    begin().catch(playFresh).catch(() => {});
  }, [applyUrl, fadeVolume]);

  // Deterministic start/stop: safe to call regardless of captured `isPlaying`.
  // The pomodoro widget (and any caller syncing a desired on/off state) should
  // use these instead of `toggle()` to avoid stale-closure toggles.
  const play = useCallback(() => {
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      // A fade out may still be running. Turn it round, or it would pause this.
      wantedRef.current = true;
      setIsPlaying(true);
      fadeVolume(audio.volume, 1);
      return;
    }
    start();
  }, [start, fadeVolume]);

  const pause = useCallback(() => {
    wantedRef.current = false;
    const audio = audioRef.current;
    if (!audio || audio.paused) return;
    const vol = audio.volume;
    setIsPlaying(false);
    fadeVolume(vol, 0, () => {
      audio.pause();
      audio.volume = 0;
    });
  }, [fadeVolume]);

  // 6. Toggle play / pause
  const toggle = useCallback(() => {
    if (isPlaying) pause();
    else play();
  }, [isPlaying, pause, play]);

  return { toggle, play, pause, isPlaying, audioRef: setAudioRef };
}
