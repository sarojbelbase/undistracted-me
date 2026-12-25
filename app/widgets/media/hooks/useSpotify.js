// ─── Shared Spotify hook ──────────────────────────────────────────────────────
//
// Used by both Focus Mode (LeftPanel → Spotify.jsx) and can be adopted by the
// canvas Spotify widget. Encapsulates playback polling, progress tracking and
// play/pause/skip controls in one place.

import { useState, useEffect, useCallback, useRef } from "react";
import { getCurrentPlayback, isSpotifyConnected, setPlayPause, skipNext, skipPrev } from "../utils";
import { spotifyPollDelay } from "./mediaHelpers";

export const useSpotify = () => {
  const [spotify, setSpotify] = useState(null);
  const [progress, setProgress] = useState(0);
  const [pending, setPending] = useState(false);
  const [skipPending, setSkipPending] = useState(null);
  const [connected, setConnected] = useState(() => isSpotifyConnected());
  const refreshTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(refreshTimerRef.current), []);

  useEffect(() => {
    const onStorage = (e) => { if (e.key === "spotify_connected") setConnected(isSpotifyConnected()); };
    globalThis.addEventListener("storage", onStorage);
    return () => globalThis.removeEventListener("storage", onStorage);
  }, []);

  // Spotify's /me/player is rate-limited: see `spotifyPollDelay`. Progress is
  // counted here between answers.
  useEffect(() => {
    if (!connected) { setSpotify(null); return; }
    let cancelled = false;
    let timerId = null;
    let run = 0;
    let empty = 0;

    // The track, or null for an empty answer.
    const fetchSpotify = async () => {
      try {
        const data = await getCurrentPlayback();
        if (cancelled) return undefined;
        if (!data?.item) { setSpotify(null); return null; }
        const p = {
          isPlaying: data.is_playing,
          title: data.item.name,
          artist: data.item.artists.map((a) => a.name).join(", "),
          albumArt: data.item.album.images[0]?.url ?? null,
          durationMs: data.item.duration_ms,
          progressMs: data.progress_ms ?? 0,
        };
        setSpotify(p);
        setProgress(p.progressMs);
        return p;
      } catch { if (!cancelled) setSpotify(null); return null; }
    };

    // A hidden tab keeps no timer: being shown starts the chain again.
    const tick = async () => {
      const mine = ++run;
      if (document.hidden) return;
      const p = await fetchSpotify();
      if (cancelled || mine !== run || document.hidden) return;
      empty = p ? 0 : empty + 1;
      timerId = setTimeout(tick, spotifyPollDelay(p, empty));
    };

    tick();
    const onVisible = () => { clearTimeout(timerId); tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { cancelled = true; clearTimeout(timerId); document.removeEventListener("visibilitychange", onVisible); };
  }, [connected]);

  const durationRef = useRef(spotify?.durationMs);
  // Mirror the duration in an effect, not during render: a discarded concurrent
  // render would otherwise leave the ref pointing at a stale duration (the 1s
  // progress interval reads durationRef.current at tick time).
  useEffect(() => { durationRef.current = spotify?.durationMs; }, [spotify?.durationMs]);

  useEffect(() => {
    if (!spotify?.isPlaying) return;
    const timerId = setInterval(() => setProgress((p) => Math.min(p + 1000, durationRef.current || p)), 1000);
    return () => clearInterval(timerId);
  }, [spotify?.isPlaying]);

  const refresh = useCallback(async () => {
    try {
      const data = await getCurrentPlayback();
      if (data?.item) {
        const p = { isPlaying: data.is_playing, title: data.item.name, artist: data.item.artists.map((a) => a.name).join(", "), albumArt: data.item.album.images[0]?.url ?? null, durationMs: data.item.duration_ms, progressMs: data.progress_ms ?? 0 };
        setSpotify(p);
        setProgress(p.progressMs);
      }
    } catch { }
  }, []);

  const handleToggle = useCallback(async () => {
    if (!spotify) return;
    setPending(true);
    try { await setPlayPause(!spotify.isPlaying); setSpotify((s) => (s ? { ...s, isPlaying: !s.isPlaying } : s)); }
    catch { } finally { setPending(false); }
  }, [spotify]);

  const handleNext = useCallback(async () => {
    setSkipPending("next");
    try { await skipNext(); clearTimeout(refreshTimerRef.current); refreshTimerRef.current = setTimeout(refresh, 500); }
    catch { } finally { setSkipPending(null); }
  }, [refresh]);

  const handlePrev = useCallback(async () => {
    setSkipPending("prev");
    try { await skipPrev(); clearTimeout(refreshTimerRef.current); refreshTimerRef.current = setTimeout(refresh, 500); }
    catch { } finally { setSkipPending(null); }
  }, [refresh]);

  return { spotify, progress, pending, skipPending, handleToggle, handleNext, handlePrev };
};
