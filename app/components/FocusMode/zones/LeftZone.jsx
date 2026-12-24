// ─── Left zone ────────────────────────────────────────────────────────────────
//
// Fully self-contained: fetches all panel data internally.
// Add a new panel by:
//   1. Creating panels/MyPanel.jsx
//   2. Adding a key to FOCUS_PANELS / FOCUS_PANEL_ORDER in panels/config.js

import { useState, useEffect, useMemo, useRef } from 'react';
import { onClockTick } from '../../../utilities/sharedClock';
import { readPomodoro, completePomodoro } from '../../../widgets/pomodoro/utils';
import { SOURCE } from '../../../widgets/pomodoro/constants';
import { useEvents, useGoogleCalendar } from '../../../hooks/useEvents';
import { getNextEventToShow } from '../../../widgets/events/utils';
import { useOccasions } from '../../../widgets/occasions/useOccasions';
import { useFocusStocks, useFocusSpotify, useChromeMedia } from '../hooks';
import { PanelTone } from '../PanelTone';
import { ZONES } from '../config';
import { useSettingsStore } from '../../../store';
import { useShallow } from 'zustand/react/shallow';

const LEFT = ZONES.left.items;
import { PomodoroPanel } from '../panels/Pomodoro';
import { EventPanel } from '../panels/Event';
import { StockPanel } from '../panels/Stock';
import { SpotifyPanel } from '../panels/Spotify';
import { OccasionPanel } from '../panels/Occasion';

// Isolated ticker: owns its own 1-second state so LeftZone itself does not
// re-render every second, preventing unnecessary cascading into sibling panels.
// Also detects timer completion (the canvas widget is unmounted in Focus Mode,
// so its own setInterval can't fire the chime/notification) and finishes the
// session here so a running pomodoro completes correctly regardless of view.
const TickingPomodoro = () => {
  const [pomodoro, setPomodoro] = useState(() => readPomodoro());
  const lastRef = useRef(null);
  // Cache the running state so the 1s tick advances `remaining` from the
  // wall-clock endTime without re-reading + JSON.parsing localStorage every
  // second. We only re-read to detect a *new* timer start (idle → running, or a
  // freshly-persisted auto-break). This is safe in Focus Mode because
  // PomodoroPanel is display-only: no external pause/resume writes happen here.
  const cachedRef = useRef(null);

  useEffect(() => onClockTick(() => {
    const cached = cachedRef.current;
    let next;
    if (cached && cached.endTime != null) {
      const remaining = Math.round((cached.endTime - Date.now()) / 1000);
      next = remaining > 0 ? { ...cached, remaining } : null;
    } else {
      next = readPomodoro();
    }
    cachedRef.current = next;
    setPomodoro(next);

    const prev = lastRef.current;
    // Detect the moment a running timer reaches zero (readPomodoro flips from a
    // positive remaining to null) and fire completion exactly once.
    if (prev && prev.remaining > 0 && (!next || next.remaining <= 0)) {
      cachedRef.current = completePomodoro(prev, SOURCE.FOCUS);
    }
    lastRef.current = next;
  }), []);

  return pomodoro ? <PomodoroPanel pomodoro={pomodoro} /> : null;
};

// Isolated media ticker: owns the Spotify/browser-media hooks so their 1s
// progress interval (and 5s poll) re-renders only this leaf + its SpotifyPanel,
// not the whole LeftZone (which would cascade into EventPanel/OccasionPanel/
// StockPanel every second during playback). Mirrors TickingPomodoro above.
// Also gates the polling on visibility: the hooks only mount when the spotify
// panel is actually rendered, so toggling it off in Settings stops the poll.
const TickingMedia = () => {
  const {
    spotify,
    progress,
    handleToggle,
    handleNext,
    handlePrev,
    pending,
    skipPending,
  } = useFocusSpotify();

  // Browser media session (SoundCloud, YouTube Music, Apple Music, etc.)
  // Only shown when Spotify is not actively playing.
  const {
    track: chromeTrack,
    sendAction: chromeSendAction,
    pending: chromePending,
    skipPending: chromeSkipPending,
  } = useChromeMedia();

  // Only treat Spotify as "active" when it is actually playing. Spotify's
  // /me/player returns the last-played track (is_playing: false) even when
  // idle, which would otherwise mask live browser media (SoundCloud, YouTube).
  const spotifyTrack = useMemo(
    () => (spotify?.isPlaying ? { ...spotify, progressMs: progress } : null),
    [spotify, progress],
  );

  const mediaTrack = spotifyTrack ? null : chromeTrack;

  if (spotifyTrack) {
    return (
      <SpotifyPanel
        track={spotifyTrack}
        onToggle={handleToggle}
        onNext={handleNext}
        onPrev={handlePrev}
        pending={pending}
        skipPending={skipPending}
      />
    );
  }
  if (mediaTrack) {
    return (
      <SpotifyPanel
        track={mediaTrack}
        onToggle={() => chromeSendAction(mediaTrack.isPlaying ? 'pause' : 'play')}
        onNext={() => chromeSendAction('next')}
        onPrev={() => chromeSendAction('previous')}
        pending={chromePending}
        skipPending={chromeSkipPending}
      />
    );
  }
  return null;
};

// Each of these loads its own data, so a panel that is off fetches nothing.
const NextEvent = () => {
  const [localEvents] = useEvents();
  const { gcalEvents } = useGoogleCalendar();
  const eventInfo = useMemo(
    () => getNextEventToShow([...localEvents, ...gcalEvents]),
    [localEvents, gcalEvents],
  );
  return eventInfo ? <EventPanel eventInfo={eventInfo} /> : null;
};

const NextOccasions = () => {
  const occasions = useOccasions();
  return occasions?.length > 0 ? <OccasionPanel occasions={occasions} /> : null;
};

const StockTicker = () => {
  const { stocks } = useFocusStocks();
  return stocks?.length > 0 ? <StockPanel stocks={stocks} /> : null;
};

/** The widget a panel is the short form of. */
const WIDGET_OF = { pomodoro: 'pomodoro', event: 'events', occasion: 'occasions', stock: 'stock', spotify: 'media' };

export const LeftZone = () => {
  const focusPanels = useSettingsStore(useShallow((s) => s.focusPanels));

  const panels = {
    pomodoro: <TickingPomodoro />,
    event: <NextEvent />,
    occasion: <NextOccasions />,
    stock: <StockTicker />,
    spotify: <TickingMedia />,
  };

  const visible = Object.entries(LEFT)
    .filter(([key, cfg]) => cfg.enable && (focusPanels[key] ?? true) && panels[key] != null)
    .sort(([, a], [, b]) => a.order - b.order)
    .map(([key]) => key);

  if (visible.length === 0) return null;

  return (
    <div
      role="none"
      className="fm-left-panel pointer-events-auto"
      style={{ zIndex: 22 }}
      onClick={e => e.stopPropagation()}
    >
      {visible.map((key) => (
        <PanelTone key={key} type={WIDGET_OF[key]}>
          {panels[key]}
        </PanelTone>
      ))}
    </div>
  );
};

// Backward-compat alias used by tests
export { LeftZone as LeftPanel };
