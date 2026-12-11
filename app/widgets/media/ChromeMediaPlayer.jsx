import { BaseWidget } from '../BaseWidget';
import { NowPlaying } from './NowPlaying';
import { chromeArtworkRing } from './hooks/mediaHelpers';

export function ChromeMediaPlayer({ onRemove, settingsPanel, chromeBgStyle, chromeInk, chromeMute, chromeBtnBg, chromeBtnBorder, chromeTrackAnimKey, activeSession, chromePendingTabId, chromeSkipPending, handleChromePlayPause, handleChromeNext, handleChromePrev }) {
  const tabSkip = chromeSkipPending?.tabId === activeSession?.tabId ? chromeSkipPending?.action : null;
  return (
    <BaseWidget className="relative p-0 flex flex-col" cardStyle={chromeBgStyle} settingsContent={settingsPanel} settingsTitle="Media" onRemove={onRemove}>
      <NowPlaying
        title={activeSession?.title || 'Playing'}
        artist={activeSession?.artist || activeSession?.host || 'Browser'}
        art={activeSession?.artwork}
        artRing={chromeArtworkRing(activeSession?.host)}
        isPlaying={activeSession?.playbackState === 'playing'}
        pending={chromePendingTabId === activeSession?.tabId}
        skipPending={tabSkip}
        canPrev={activeSession?.canGoPrev !== false}
        onPlayPause={() => handleChromePlayPause(activeSession)}
        onPrev={() => handleChromePrev(activeSession)}
        onNext={() => handleChromeNext(activeSession)}
        trackAnimKey={chromeTrackAnimKey}
        ink={chromeInk} mute={chromeMute} btnBg={chromeBtnBg} btnBorder={chromeBtnBorder}
      />
    </BaseWidget>
  );
}
