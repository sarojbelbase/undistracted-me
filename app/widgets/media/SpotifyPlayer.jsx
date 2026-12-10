import { SkipStartFill, SkipEndFill, PlayFill, PauseFill } from '../../icons';
import { TooltipBtn } from '../../components/ui/TooltipBtn';
import { BaseWidget } from '../BaseWidget';
import { useWidgetSize } from '../WidgetSizeContext';

export function SpotifyPlayer({ onRemove, settingsPanel, bgStyle, inkColor, muteColor, btnBg, btnBorder, hasBg, track, trackAnimKey, spotifyPending, spotifySkipPending, handlePlayPause, handleNext, handlePrev }) {
  const { tier } = useWidgetSize();
  const tiny = tier === 'xs';
  const compact = tier === 'xs' || tier === 's';
  const roomy = tier === 'l' || tier === 'xl';
  const isSkip = (dir) => spotifySkipPending === dir;
  const spinColor = hasBg ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.45)';
  return (
    <BaseWidget className="relative p-0 flex flex-col" cardStyle={bgStyle} settingsContent={settingsPanel} settingsTitle="Media" onRemove={onRemove}>
      {track.albumArt && (
        <div className="absolute inset-0 rounded-2xl overflow-hidden">
          <img src={track.albumArt} alt="" className="w-full h-full object-cover opacity-30" />
          <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.52)' }} />
        </div>
      )}
      <div className={`relative z-10 flex flex-col h-full ${compact ? 'p-2 justify-center' : 'p-4'} gap-2`}>
        <div key={trackAnimKey} className="flex flex-col gap-2" style={trackAnimKey > 0 ? { animation: 'spotifyTrackIn 0.45s cubic-bezier(0.22,1,0.36,1) both' } : undefined}>
          {track.albumArt && !compact && <div className="flex justify-center"><img src={track.albumArt} alt="" decoding="async" className={`${roomy ? '' : 'w-20 h-20'} rounded-xl shadow-lg object-cover`} style={roomy ? { width: 'min(46cqmin, 60cqw)', height: 'min(46cqmin, 60cqw)' } : undefined} /></div>}
          {!tiny && <div className="flex flex-col gap-0.5 min-w-0 mt-1">
            <div className="truncate text-sm font-semibold" style={{ color: inkColor }}>{track.title}</div>
            <div className="truncate text-xs" style={{ color: muteColor }}>{track.artist}</div>
          </div>}
        </div>
        <div className="flex items-center justify-center gap-3 pt-1">
          {!tiny && <div className="relative">
            {isSkip('prev') && <div className="absolute animate-spin pointer-events-none rounded-full" style={{ inset: '-3px', border: '2px solid rgba(255,255,255,0.1)', borderTopColor: spinColor }} aria-hidden="true" />}
            {/* TooltipBtn renders the <button>: no nested button */}
            <TooltipBtn tooltip="Previous" aria-label="Previous" onClick={handlePrev} className="w-8 h-8 rounded-full flex items-center justify-center hover:opacity-80" style={{ backgroundColor: btnBg, color: inkColor, border: btnBorder, opacity: isSkip('prev') ? 0.6 : 1, transition: 'opacity 0.2s' }}><SkipStartFill size={13} /></TooltipBtn>
          </div>}
          <div className="relative">
            {spotifyPending && <div className="absolute animate-spin pointer-events-none rounded-full" style={{ inset: '-3px', border: '2px solid rgba(0,0,0,0.08)', borderTopColor: 'rgba(0,0,0,0.55)' }} aria-hidden="true" />}
            <TooltipBtn tooltip={track.isPlaying ? 'Pause' : 'Play'} aria-label={track.isPlaying ? 'Pause' : 'Play'} onClick={handlePlayPause} className="w-10 h-10 rounded-full flex items-center justify-center shadow-md hover:scale-105" style={{ backgroundColor: 'rgba(255,255,255,0.9)', color: '#000', opacity: spotifyPending ? 0.65 : 1, transition: 'opacity 0.2s, transform 0.15s' }}>{track.isPlaying ? <PauseFill size={16} /> : <PlayFill size={16} />}</TooltipBtn>
          </div>
          {!tiny && <div className="relative">
            {isSkip('next') && <div className="absolute animate-spin pointer-events-none rounded-full" style={{ inset: '-3px', border: '2px solid rgba(255,255,255,0.1)', borderTopColor: spinColor }} aria-hidden="true" />}
            <TooltipBtn tooltip="Next" aria-label="Next" onClick={handleNext} className="w-8 h-8 rounded-full flex items-center justify-center hover:opacity-80" style={{ backgroundColor: btnBg, color: inkColor, border: btnBorder, opacity: isSkip('next') ? 0.6 : 1, transition: 'opacity 0.2s' }}><SkipEndFill size={13} /></TooltipBtn>
          </div>}
        </div>
      </div>
    </BaseWidget>
  );
}
