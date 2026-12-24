/**
 * useSpotifyPlayback: Spotify playback state, polling, album colour,
 * account sync, and play/pause/skip controls.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { getCurrentPlayback, setPlayPause, skipNext, skipPrev, extractAlbumColor, isSpotifyConnected } from '../utils';
import { parseTrack, spotifyPollDelay } from './mediaHelpers';
import { useOnline } from '../../../hooks/useOnline';

export const SPOTIFY_ACCOUNT_CHANGED = 'spotify_account_changed';

export function useSpotifyPlayback(connected, setConnected) {
  const [track, setTrack] = useState(null);
  const [trackAnimKey, setTrackAnimKey] = useState(0);
  const prevTrackIdRef = useRef(null);
  const [albumColor, setAlbumColor] = useState(null);
  const lastArtRef = useRef(null);
  const colorReqRef = useRef(0);
  const [pending, setPending] = useState(false);
  const [skipPending, setSkipPending] = useState(null);
  const online = useOnline();
  const skipTimerRef = useRef(null);

  useEffect(() => {
    if (!track) return;
    const id = track.title + track.artist;
    if (id !== prevTrackIdRef.current) { prevTrackIdRef.current = id; setTrackAnimKey(k => k + 1); }
  }, [track?.title, track?.artist]);

  const fetchPlayback = useCallback(async () => {
    try {
      const data = await getCurrentPlayback();
      const t = parseTrack(data);
      setTrack(t);
      if (!t) { setAlbumColor(null); lastArtRef.current = null; }
      return t;
    } catch (e) {
      if (e.message === 'not_authenticated') {
        setTrack(null);
        // Do NOT setConnected(false) here: getAccessToken() returns null (and
        // apiCall throws 'not_authenticated') on a *transient* refresh failure
        // too: a network hiccup would otherwise flip the widget back to the
        // "Connect Spotify" onboarding screen. Genuine disconnects are handled
        // by the SPOTIFY_ACCOUNT_CHANGED event (see Accounts.jsx), matching the
        // Focus Mode useSpotify hook's behavior.
      }
    }
    return null;
  }, []);

  // Cross-window disconnect: `SPOTIFY_ACCOUNT_CHANGED` above only fires in the
  // window that performed the action. `disconnectSpotify()` removes the
  // `spotify_connected` localStorage flag, which emits a `storage` event in
  // every *other* open tab: so a genuine disconnect in one tab flips this
  // widget off without reacting to transient poll failures (those no longer
  // touch `connected`). Mirrors useSpotify.js.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === 'spotify_connected') setConnected(isSpotifyConnected());
    };
    globalThis.addEventListener('storage', onStorage);
    return () => globalThis.removeEventListener('storage', onStorage);
  }, [setConnected]);

  useEffect(() => {
    if (!track?.albumArt || track.albumArt === lastArtRef.current) return;
    lastArtRef.current = track.albumArt;
    const req = ++colorReqRef.current;
    extractAlbumColor(track.albumArt).then((color) => {
      // Ignore stale/out-of-order resolutions: rapid skips can resolve a
      // previous album's colour after the current one.
      if (req === colorReqRef.current) setAlbumColor(color);
    });
    return () => {
      colorReqRef.current++; // invalidate the in-flight extraction
    };
  }, [track?.albumArt]);

  useEffect(() => {
    if (!connected || !online) return;
    let timer;
    let run = 0; // a newer run, or a hidden page, ends the older chain
    let empty = 0;
    const stopPoll = () => { run += 1; clearTimeout(timer); };
    const poll = async () => {
      const mine = run;
      const t = await fetchPlayback();
      if (mine !== run) return;
      empty = t ? 0 : empty + 1;
      timer = setTimeout(poll, spotifyPollDelay(t, empty));
    };
    const onVis = () => { stopPoll(); if (document.visibilityState === 'visible') poll(); };
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => { stopPoll(); document.removeEventListener('visibilitychange', onVis); };
  }, [connected, online, fetchPlayback]);

  useEffect(() => () => clearTimeout(skipTimerRef.current), []);

  useEffect(() => {
    const handler = ({ detail }) => {
      setConnected(detail.connected);
      if (detail.connected) fetchPlayback();
      else { setTrack(null); setAlbumColor(null); }
    };
    globalThis.addEventListener(SPOTIFY_ACCOUNT_CHANGED, handler);
    return () => globalThis.removeEventListener(SPOTIFY_ACCOUNT_CHANGED, handler);
  }, [fetchPlayback]);

  const handlePlayPause = async () => {
    if (!track) return;
    setPending(true);
    try { await setPlayPause(!track.isPlaying); setTrack(t => t ? { ...t, isPlaying: !t.isPlaying } : t); }
    finally { setPending(false); }
  };
  const handleNext = async () => {
    setSkipPending('next');
    try { await skipNext(); clearTimeout(skipTimerRef.current); skipTimerRef.current = setTimeout(fetchPlayback, 400); }
    finally { setSkipPending(null); }
  };
  const handlePrev = async () => {
    setSkipPending('prev');
    try { await skipPrev(); clearTimeout(skipTimerRef.current); skipTimerRef.current = setTimeout(fetchPlayback, 400); }
    finally { setSkipPending(null); }
  };

  return { track, trackAnimKey, albumColor, pending, skipPending, fetchPlayback, handlePlayPause, handleNext, handlePrev };
}
