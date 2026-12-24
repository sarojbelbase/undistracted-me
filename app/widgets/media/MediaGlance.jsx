import { PlayFill, PauseFill } from '../../icons';
import { TooltipBtn } from '../../components/ui/TooltipBtn';
import { MediaIcon } from '../../assets/svg/MediaIcon';
import { BaseWidget } from '../BaseWidget';
import { EmptyState } from '../../components/ui/EmptyState';
import { mono, onMono } from '../../theme/mono';
import config from './config';
import { OfflineMark } from '../../components/ui/NoInternet';

/**
 * Reduced faces for the Media widget: 1x1 (art or note glyph + play/pause) and
 * 2x1 (strip: art, title and artist, play/pause). Skip buttons and the extra
 * spacing of the 2x2 card are dropped; colours come from the same resolved
 * ink/background as the full player.
 */
export function MediaGlance({
  row, onRemove, settingsPanel, cardStyle, ink, mute, hasBg, art, title, artist,
  isPlaying, pending, onPlayPause, offline = false,
}) {
  const label = isPlaying ? 'Pause' : 'Play';
  const size = row ? 48 : 30;
  const btn = row ? 'w-10 h-10' : 'w-9 h-9';
  const playBtn = offline ? <span style={{ color: ink }}><OfflineMark /></span> : (
    <div className="relative shrink-0">
      {pending && <div className="absolute animate-spin pointer-events-none rounded-full" style={{ inset: '-3px', border: '2px solid rgba(0,0,0,0.08)', borderTopColor: 'rgba(0,0,0,0.55)' }} aria-hidden="true" />}
      <TooltipBtn
        tooltip={label}
        aria-label={label}
        onClick={onPlayPause}
        className={`${btn} shrink-0 rounded-full flex items-center justify-center shadow-md hover:scale-105 active:scale-95`}
        style={{ backgroundColor: mono('rgba(255,255,255,0.9)'), color: onMono('#000'), opacity: pending ? 0.65 : 1, transition: 'opacity 0.2s, transform 0.15s' }}
      >
        {isPlaying ? <PauseFill size={16} /> : <PlayFill size={16} />}
      </TooltipBtn>
    </div>
  );
  const thumb = art ? (
    <img src={art} alt="" decoding="async" className="rounded-xl shadow-lg object-cover shrink-0" style={{ width: size, height: size, aspectRatio: '1' }} />
  ) : (
    <MediaIcon size={row ? 28 : 24} className="shrink-0" style={{ color: mute, opacity: 0.7 }} />
  );
  return (
    <BaseWidget className="relative p-0 flex flex-col" cardStyle={cardStyle} settingsContent={settingsPanel} settingsTitle={config.title} onRemove={onRemove}>
      {art && hasBg && (
        <div className="media-backdrop absolute inset-0 rounded-2xl overflow-hidden">
          <img src={art} alt="" className="w-full h-full object-cover opacity-30" />
          <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.52)' }} />
        </div>
      )}
      {row ? (
        <div className="relative z-10 flex items-center flex-1 min-h-0 min-w-0 gap-3 px-3.5">
          {thumb}
          <div className="flex flex-col gap-0.5 min-w-0 flex-1">
            <div className="truncate text-sm font-semibold" style={{ color: ink }}>{title}</div>
            <div className="truncate text-xs" style={{ color: mute }}>{artist}</div>
          </div>
          {playBtn}
        </div>
      ) : (
        <div className="relative z-10 flex flex-col items-center justify-center flex-1 min-h-0 gap-1.5 p-3">
          {thumb}
          {playBtn}
        </div>
      )}
    </BaseWidget>
  );
}

/** Empty / not-connected face for 1x1 and 2x1: one glyph and one line. */
export function MediaGlanceEmpty({ onRemove, settingsPanel, cardStyle, title }) {
  return (
    <BaseWidget className="p-0 flex flex-col items-center justify-center" cardStyle={cardStyle} settingsContent={settingsPanel} settingsTitle={config.title} onRemove={onRemove}>
      <EmptyState fill size="sm" icon={<MediaIcon size={18} />} title={title} />
    </BaseWidget>
  );
}
