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
import { lazyPanel } from '../lazyPanel';
import { EmptyState } from '../../components/ui/EmptyState';
import { useWidgetSize } from '../WidgetSizeContext';
import { MediaGlance, MediaGlanceEmpty } from './MediaGlance';
import { EMPTY_STATES, nextStep } from '../../constants/emptyStates';
import config from './config';
import { NoInternet } from '../../components/ui/NoInternet';
import { useOnline } from '../../hooks/useOnline';

const SettingsPanel = lazyPanel(() => import('./Settings'), 'SpotifySettings');
const SpotifySettings = SettingsPanel.Component;

export const Widget = ({ onRemove }) => {
  const { cols, rows } = useWidgetSize();
  const isDefault = cols === 2 && rows === 2;
  const [connected, setConnected] = useState(() => isSpotifyConnected());
  const online = useOnline();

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
  const chromeHasBg = !!activeSession?.artwork && !!activeChromeColor;
  const { bgStyle: chromeBgStyle, ink: chromeInk, mute: chromeMute, btnBg: chromeBtnBg, btnBorder: chromeBtnBorder } = resolveColors(activeChromeColor, chromeHasBg);

  const hasBg = !!track?.albumArt;
  const { bgStyle, ink: inkColor, mute: muteColor, btnBg, btnBorder } = resolveColors(albumColor, hasBg);

  // Function form so the settings content receives `onClose`: lets the connect
  // CTA close the Media modal before opening the Accounts dialog (no stacked dialogs).
  const settingsPanel = (onClose) => <SpotifySettings onClose={onClose} />;

  // Spotify is all there is to show and it cannot be reached. A tab's own media still plays.
  const offline = connected && !online && !chromeMediaSessions.length;
  if (offline && !track) {
    return (
      <BaseWidget preload={SettingsPanel.preload} className="flex flex-col items-center justify-center" onRemove={onRemove} settingsContent={settingsPanel} settingsTitle={config.title}>
        <NoInternet fill size="sm" compact={!isDefault} row={!isDefault && cols >= 2} />
      </BaseWidget>
    );
  }

  // ── Reduced faces (1x1 tile, 2x1 strip): same data and colours, fewer elements
  if (!isDefault) {
    const row = cols >= 2;
    const chromeActive = (!connected || !track?.isPlaying) && chromeMediaSessions.length;
    if (!chromeActive && !(connected && track)) {
      const title = connected || chromeMediaSessions.length ? EMPTY_STATES.media.empty.title : EMPTY_STATES.media.unconnected.title;
      return <MediaGlanceEmpty onRemove={onRemove} settingsPanel={SPOTIFY_CLIENT_ID ? settingsPanel : undefined} cardStyle={bgStyle} title={title} />;
    }
    if (chromeActive) {
      const chromePlaying = activeSession?.playbackState === 'playing';
      return <MediaGlance
        row={row} onRemove={onRemove} settingsPanel={settingsPanel}
        cardStyle={chromeBgStyle} ink={chromeInk} mute={chromeMute} hasBg={chromeHasBg}
        art={activeSession?.artwork} title={activeSession?.title || 'Playing'}
        artist={activeSession?.artist || activeSession?.host || 'Browser'}
        isPlaying={chromePlaying} pending={chromePendingTabId === activeSession?.tabId}
        onPlayPause={() => handleChromePlayPause(activeSession)}
      />;
    }
    return <MediaGlance
      row={row} onRemove={onRemove} settingsPanel={settingsPanel}
      cardStyle={bgStyle} ink={inkColor} mute={muteColor} hasBg={hasBg}
      art={track.albumArt} title={track.title} artist={track.artist}
      isPlaying={track.isPlaying} pending={spotifyPending}
      onPlayPause={handlePlayPause} offline={offline}
    />;
  }

  // Not set up
  if (!SPOTIFY_CLIENT_ID && !chromeMediaSessions.length) {
    return (
      <BaseWidget preload={SettingsPanel.preload} className="p-4 flex flex-col items-center justify-center gap-2" onRemove={onRemove}>
        <MediaIcon size={28} className="opacity-20" />
        <p className="w-muted text-center text-xs">Set <code className="font-mono">SPOTIFY_CLIENT_ID</code><br />in media/utils.js</p>
      </BaseWidget>
    );
  }

  // Not connected
  if (!connected && !chromeMediaSessions.length) {
    return (
      <BaseWidget preload={SettingsPanel.preload} className="flex flex-col items-center justify-center" onRemove={onRemove} settingsContent={settingsPanel} settingsTitle={config.title}>
        <EmptyState
          fill
          size="sm"
          icon={<MediaIcon size={18} />}
          title={EMPTY_STATES.media.unconnected.title}
          text={nextStep(EMPTY_STATES.media.unconnected)}
        />
      </BaseWidget>
    );
  }

  // Connected, nothing playing
  if (connected && !track && !chromeMediaSessions.length) {
    return (
      <BaseWidget preload={SettingsPanel.preload} className="p-4 flex flex-col items-center justify-center gap-2" cardStyle={bgStyle} settingsContent={settingsPanel} settingsTitle={config.title} onRemove={onRemove}>
        <EmptyState
          fill
          size="sm"
          icon={<MediaIcon size={18} />}
          title={EMPTY_STATES.media.empty.title}
          text={nextStep(EMPTY_STATES.media.empty)}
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
    offline={offline}
    onRemove={onRemove} settingsPanel={settingsPanel}
    bgStyle={bgStyle} inkColor={inkColor} muteColor={muteColor}
    btnBg={btnBg} btnBorder={btnBorder} hasBg={hasBg}
    track={track} trackAnimKey={trackAnimKey}
    spotifyPending={spotifyPending} spotifySkipPending={spotifySkipPending}
    handlePlayPause={handlePlayPause} handleNext={handleNext} handlePrev={handlePrev}
  />;
};
