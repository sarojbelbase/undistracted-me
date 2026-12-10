import { SkipStartFill, SkipEndFill, PlayFill, PauseFill } from '../../icons';
import { TooltipBtn } from '../../components/ui/TooltipBtn';
import { BaseWidget } from '../BaseWidget';
import { useWidgetSize } from '../WidgetSizeContext';
import { chromeArtworkRing } from './hooks/mediaHelpers';

function ChromePlayPauseBtn({ session, pending, onClick }) {
  const isPlaying = session?.playbackState === 'playing';
  return (
    <div className="relative">
      {pending && <div className="absolute animate-spin pointer-events-none rounded-full" style={{ inset: '-3px', border: '2px solid rgba(0,0,0,0.08)', borderTopColor: 'rgba(0,0,0,0.55)' }} aria-hidden="true" />}
      {/* TooltipBtn renders the <button>: no nested button */}
      <TooltipBtn tooltip={isPlaying ? 'Pause' : 'Play'} onClick={onClick}
        aria-label={isPlaying ? 'Pause' : 'Play'}
        className="w-10 h-10 rounded-full flex items-center justify-center shadow-md hover:scale-105 active:scale-95"
        style={{ backgroundColor: 'rgba(255,255,255,0.9)', color: '#000', opacity: pending ? 0.65 : 1, transition: 'opacity 0.2s, transform 0.15s' }}>
        {isPlaying ? <PauseFill size={16} /> : <PlayFill size={16} />}
      </TooltipBtn>
    </div>
  );
}

function ChromeSkipBtn({ direction, session, pending, onClick, btnBg, ink, border }) {
  const Icon = direction === 'prev' ? SkipStartFill : SkipEndFill;
  const disabled = session?.canGoPrev === false && direction === 'prev';
  let opacity = 1;
  if (disabled) opacity = 0.2;
  else if (pending) opacity = 0.6;
  return (
    <div className="relative">
      {pending && <div className="absolute animate-spin pointer-events-none rounded-full" style={{ inset: '-3px', border: '2px solid rgba(255,255,255,0.1)', borderTopColor: 'rgba(255,255,255,0.7)' }} aria-hidden="true" />}
      {/* TooltipBtn renders the <button>: no nested button */}
      <TooltipBtn tooltip={direction === 'prev' ? 'Previous' : 'Next'} onClick={onClick} disabled={disabled}
        aria-label={direction === 'prev' ? 'Previous' : 'Next'}
        className="w-8 h-8 rounded-full flex items-center justify-center hover:opacity-80 active:scale-90"
        style={{ backgroundColor: btnBg, color: ink, border, opacity, cursor: disabled ? 'default' : undefined, transition: 'opacity 0.2s' }}>
        <Icon size={13} />
      </TooltipBtn>
    </div>
  );
}

export function ChromeMediaPlayer({ onRemove, settingsPanel, chromeBgStyle, chromeInk, chromeMute, chromeBtnBg, chromeBtnBorder, chromeTrackAnimKey, activeSession, chromePendingTabId, chromeSkipPending, handleChromePlayPause, handleChromeNext, handleChromePrev }) {
  const { tier } = useWidgetSize();
  const tiny = tier === 'xs';
  const compact = tier === 'xs' || tier === 's';
  const roomy = tier === 'l' || tier === 'xl';
  const artSize = roomy ? 'min(46cqmin, 60cqw)' : 80;
  return (
    <BaseWidget className="relative p-0 flex flex-col" cardStyle={chromeBgStyle} settingsContent={settingsPanel} settingsTitle="Media" onRemove={onRemove}>
      {activeSession?.artwork && (
        <div className="absolute inset-0 rounded-2xl overflow-hidden">
          <img src={activeSession.artwork} alt="" className="w-full h-full object-cover opacity-25" style={{ transition: 'opacity 0.4s' }} />
          <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.54)' }} />
        </div>
      )}
      <div className={`relative z-10 flex flex-col flex-1 ${compact ? 'p-2 justify-center' : 'p-4'} gap-2 min-h-0`}>
        <div key={chromeTrackAnimKey} className="flex flex-col gap-2" style={chromeTrackAnimKey > 0 ? { animation: 'spotifyTrackIn 0.45s cubic-bezier(0.22,1,0.36,1) both' } : undefined}>
          {activeSession?.artwork && !compact && (
            <div className="flex justify-center">
              <img src={activeSession.artwork} alt="" decoding="async" className="rounded-xl shadow-lg object-cover" style={{ width: artSize, height: artSize, ...chromeArtworkRing(activeSession?.host) }} />
            </div>
          )}
          {!tiny && <div className="flex flex-col gap-0.5 min-w-0 mt-1">
            <div className="truncate text-sm font-semibold" style={{ color: chromeInk }}>{activeSession?.title || 'Playing'}</div>
            <div className="truncate text-xs" style={{ color: chromeMute }}>{activeSession?.artist || activeSession?.host || 'Browser'}</div>
          </div>}
        </div>
        <div className="flex items-center justify-center gap-3 pt-1">
          {!tiny && <ChromeSkipBtn direction="prev" session={activeSession} pending={chromeSkipPending?.tabId === activeSession?.tabId && chromeSkipPending?.action === 'prev'} onClick={() => handleChromePrev(activeSession)} btnBg={chromeBtnBg} ink={chromeInk} border={chromeBtnBorder} />}
          <ChromePlayPauseBtn session={activeSession} pending={chromePendingTabId === activeSession?.tabId} onClick={() => handleChromePlayPause(activeSession)} />
          {!tiny && <ChromeSkipBtn direction="next" session={activeSession} pending={chromeSkipPending?.tabId === activeSession?.tabId && chromeSkipPending?.action === 'next'} onClick={() => handleChromeNext(activeSession)} btnBg={chromeBtnBg} ink={chromeInk} border={chromeBtnBorder} />}
        </div>
      </div>
    </BaseWidget>
  );
}
