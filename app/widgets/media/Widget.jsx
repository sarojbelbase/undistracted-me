import { useState, useEffect } from 'react';
import { MediaIcon } from '../../assets/svg/MediaIcon';
import { BaseWidget } from '../BaseWidget';
import { SPOTIFY_CLIENT_ID, isSpotifyConnected } from './utils';
import { useChromeMedia } from './hooks/useChromeMedia';
import { useChromeSessionManager } from './hooks/useChromeSessionManager';
import { useSpotifyPlayback } from './hooks/useSpotifyPlayback';
import { resolveColors, selectActiveSession } from './hooks/mediaHelpers';
import { ChromeMediaPlayer } from './ChromeMediaPlayer';
import { SpotifyPlayer } from './SpotifyPlayer';
import { SpotifySettings } from './Settings';
import { EmptyFace } from '../weather/EmptyFace';
import { useUIStore } from '../../store/useUIStore';
import { useWidgetSize } from '../WidgetSizeContext';

export const Widget = ({ onRemove }) => {
  const { cols, rows } = useWidgetSize();
  const [connected, setConnected] = useState(() => isSpotifyConnected());

  const {
    track, trackAnimKey, albumColor,
    pending: spotifyPending, skipPending: spotifySkipPending,
    handlePlayPause, handleNext, handlePrev,
  } = useSpotifyPlayback(connected, setConnected);

  const { sessions: chromeMediaSessions } = useChromeMedia();

  const {
    albumColors: chromeAlbumColors,
    pendingTabId: chromePendingTabId,
    skipPending: chromeSkipPending,
    trackAnimKey: chromeTrackAnimKey,
    setTrackAnimKey: setChromeTrackAnimKey,
    prevTrackIdRef: prevChromeTrackIdRef,
    playPause: handleChromePlayPause,
    skipNext: handleChromeNext,
    skipPrev: handleChromePrev,
  } = useChromeSessionManager(chromeMediaSessions);

  const activeSession = selectActiveSession(chromeMediaSessions);

  useEffect(() => {
    if (!activeSession) return;
    const id = (activeSession.title ?? '') + (activeSession.artist ?? '');
    if (id !== prevChromeTrackIdRef.current) { prevChromeTrackIdRef.current = id; setChromeTrackAnimKey(k => k + 1); }
  }, [activeSession?.title, activeSession?.artist]);

  const activeChromeColor = activeSession ? (chromeAlbumColors[activeSession.tabId] ?? null) : null;
  // Artwork always gets the dark underlay, so light ink applies as soon as it exists
  // (the album colour may arrive a moment later).
  const chromeHasBg = !!activeSession?.artwork;
  const { bgStyle: chromeBgStyle, ink: chromeInk, mute: chromeMute, btnBg: chromeBtnBg, btnBorder: chromeBtnBorder } = resolveColors(activeChromeColor, chromeHasBg);

  const hasBg = !!track?.albumArt;
  const { bgStyle, ink: inkColor, mute: muteColor, btnBg, btnBorder } = resolveColors(albumColor, hasBg);

  // Function form so the settings content receives `onClose`: lets the connect
  // CTA close the Media modal before opening the Accounts dialog (no stacked dialogs).
  const settingsPanel = (onClose) => <SpotifySettings onClose={onClose} />;

  // Nothing to play: one line, plus a connect action when Spotify can be linked.
  if (!chromeMediaSessions.length && (!connected || !track)) {
    const canConnect = !!SPOTIFY_CLIENT_ID && !connected;
    return (
      <BaseWidget className="p-4 flex flex-col" settingsContent={settingsPanel} settingsTitle="Media" onRemove={onRemove}>
        <EmptyFace
          cols={cols}
          rows={rows}
          icon={<MediaIcon size={18} />}
          line="Nothing playing"
          verb={canConnect ? 'Connect' : 'Nothing playing'}
          actionLabel="Connect Spotify"
          onAction={canConnect ? () => useUIStore.getState().openAccountsDialog() : undefined}
        />
      </BaseWidget>
    );
  }

  // Chrome media fallback: also takes over when Spotify is connected but idle
  // (is_playing: false), so a stale last-played track can't mask live browser
  // media (SoundCloud, YouTube, etc.).
  if ((!connected || !track?.isPlaying) && chromeMediaSessions.length) {
    return <ChromeMediaPlayer
      onRemove={onRemove} settingsPanel={settingsPanel}
      chromeBgStyle={chromeBgStyle} chromeInk={chromeInk} chromeMute={chromeMute}
      chromeBtnBg={chromeBtnBg} chromeBtnBorder={chromeBtnBorder}
      chromeTrackAnimKey={chromeTrackAnimKey} activeSession={activeSession}
      chromePendingTabId={chromePendingTabId} chromeSkipPending={chromeSkipPending}
      handleChromePlayPause={handleChromePlayPause}
      handleChromeNext={handleChromeNext} handleChromePrev={handleChromePrev}
    />;
  }

  return <SpotifyPlayer
    onRemove={onRemove} settingsPanel={settingsPanel}
    bgStyle={bgStyle} inkColor={inkColor} muteColor={muteColor}
    btnBg={btnBg} btnBorder={btnBorder}
    track={track} trackAnimKey={trackAnimKey}
    spotifyPending={spotifyPending} spotifySkipPending={spotifySkipPending}
    handlePlayPause={handlePlayPause} handleNext={handleNext} handlePrev={handlePrev}
  />;
};
