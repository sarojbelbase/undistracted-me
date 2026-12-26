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
// The canvas widget is unmounted in Focus Mode, so a session that reaches zero
// here is ended here.
const TickingPomodoro = () => {
  const [pomodoro, setPomodoro] = useState(() => readPomodoro());
  const lastRef = useRef(null);

  useEffect(() => onClockTick(() => {
    // Read every time: another tab may have paused, reset or replaced it.
    const stored = readPomodoro();
    const prev = lastRef.current;
    // It reads as gone at zero. completePomodoro leaves a paused or reset one alone.
    const next = prev && !stored ? completePomodoro(prev, SOURCE.FOCUS) : stored;
    lastRef.current = next;
    setPomodoro(next);
    // The session has to end in a hidden tab too.
  }, { background: true }), []);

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
