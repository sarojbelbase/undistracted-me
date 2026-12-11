import { SkipStartFill, SkipEndFill, PlayFill, PauseFill, MusicNoteBeamed } from '../../icons';
import { TooltipBtn } from '../../components/ui/TooltipBtn';
import { useWidgetSize } from '../WidgetSizeContext';

const clip1 = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 };
const clamp2 = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minWidth: 0 };

// xs 1x1 glance · strip 2x1 · wide 3x2 · card 2x2 (and anything else)
const faceFor = (cols, rows) => {
  if (cols === 1 && rows === 1) return 'xs';
  if (rows === 1) return 'strip';
  if (cols >= 3) return 'wide';
  return 'card';
};

// Spinner ring that follows the button's own colour.
const Ring = () => (
  <div
    className="absolute animate-spin pointer-events-none rounded-full"
    style={{ inset: '-3px', border: '2px solid color-mix(in srgb, currentColor 14%, transparent)', borderTopColor: 'currentColor' }}
    aria-hidden="true"
  />
);

// Over album art the card is always darkened, so the play button is a fixed
// light disc there. With no art it follows the theme accent.
const PlayButton = ({ isPlaying, pending, onClick, size, onArt }) => (
  <div className="relative" style={{ color: onArt ? 'rgba(255,255,255,0.7)' : 'var(--w-ink-3)', flexShrink: 0 }}>
    {pending && <Ring />}
    <TooltipBtn
      tooltip={isPlaying ? 'Pause' : 'Play'}
      aria-label={isPlaying ? 'Pause' : 'Play'}
      onClick={onClick}
      className="rounded-full flex items-center justify-center shadow-md hover:scale-105 active:scale-95"
      style={{
        width: size,
        height: size,
        backgroundColor: onArt ? 'rgba(255,255,255,0.92)' : 'var(--w-accent)',
        color: onArt ? '#111' : 'var(--w-accent-fg)',
        opacity: pending ? 0.65 : 1,
        transition: 'opacity 0.2s, transform 0.15s',
      }}
    >
      {isPlaying ? <PauseFill size={size * 0.4} /> : <PlayFill size={size * 0.4} />}
    </TooltipBtn>
  </div>
);

const SkipButton = ({ dir, pending, disabled, onClick, ink, btnBg, btnBorder, onArt }) => {
  const Icon = dir === 'prev' ? SkipStartFill : SkipEndFill;
  let opacity = 1;
  if (disabled) opacity = 0.25;
  else if (pending) opacity = 0.6;
  return (
    <div className="relative" style={{ color: onArt ? 'rgba(255,255,255,0.7)' : 'var(--w-ink-3)', flexShrink: 0 }}>
      {pending && <Ring />}
      <TooltipBtn
        tooltip={dir === 'prev' ? 'Previous' : 'Next'}
        aria-label={dir === 'prev' ? 'Previous' : 'Next'}
        onClick={onClick}
        disabled={disabled}
        className="w-8 h-8 rounded-full flex items-center justify-center hover:opacity-80 active:scale-90"
        style={{ backgroundColor: btnBg, color: ink, border: btnBorder, opacity, cursor: disabled ? 'default' : undefined, transition: 'opacity 0.2s' }}
      >
        <Icon size={13} />
      </TooltipBtn>
    </div>
  );
};

// Album art, or a quiet note tile when the source has none.
const Art = ({ src, ring, style }) => (
  src ? (
    <img src={src} alt="" decoding="async" className="object-cover shadow-lg" style={{ borderRadius: 12, display: 'block', flexShrink: 0, ...ring, ...style }} />
  ) : (
    <div
      aria-hidden="true"
      style={{ borderRadius: 12, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--w-surface-2)', border: '1px solid var(--w-divider)', color: 'var(--w-ink-4)', ...style }}
    >
      <MusicNoteBeamed size="38%" />
    </div>
  )
);

/**
 * NowPlaying: the one playing face shared by the Spotify and browser sources.
 * Branches on the card size:
 *   1x1  the art with a play or pause button on it
 *   2x1  art thumbnail, title and artist, play
 *   2x2  art, title, artist, controls
 *   3x2  art left; title, artist and controls right
 */
export function NowPlaying({
  title, artist, art, artRing,
  isPlaying, pending, skipPending, canPrev = true,
  onPlayPause, onPrev, onNext,
  trackAnimKey = 0, ink, mute, btnBg, btnBorder,
}) {
  const { cols, rows } = useWidgetSize();
  const face = faceFor(cols, rows);
  const onArt = !!art;
  const anim = trackAnimKey > 0 ? { animation: 'spotifyTrackIn 0.45s cubic-bezier(0.22,1,0.36,1) both' } : undefined;
  const skip = (dir, handler) => (
    <SkipButton
      dir={dir}
      pending={skipPending === dir}
      disabled={dir === 'prev' && canPrev === false}
      onClick={handler}
      ink={ink} btnBg={btnBg} btnBorder={btnBorder} onArt={onArt}
    />
  );

  // The art, dimmed and darkened, sits behind every face except the 1x1 where
  // it is the face.
  const underlay = art && (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
      <img src={art} alt="" className="w-full h-full object-cover" style={{ opacity: face === 'xs' ? 1 : 0.3 }} />
      <div className="absolute inset-0" style={{ background: face === 'xs' ? 'rgba(0,0,0,0.28)' : 'rgba(0,0,0,0.52)' }} />
    </div>
  );

  let body;
  if (face === 'xs') {
    body = (
      <div className="flex items-center justify-center" style={{ flex: 1, minHeight: 0 }} title={artist ? `${title}, ${artist}` : title}>
        <PlayButton isPlaying={isPlaying} pending={pending} onClick={onPlayPause} size={44} onArt={onArt} />
      </div>
    );
  } else if (face === 'strip') {
    body = (
      <div key={trackAnimKey} className="flex items-center" style={{ flex: 1, minHeight: 0, padding: 12, gap: 10, ...anim }}>
        <Art src={art} ring={artRing} style={{ height: 'min(100%, 62px)', aspectRatio: '1 / 1', borderRadius: 10 }} />
        <div className="flex flex-col" style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <div style={{ ...clamp2, fontSize: '0.85rem', fontWeight: 600, color: ink, lineHeight: 1.2 }}>{title}</div>
          <div style={{ ...clip1, fontSize: '0.72rem', color: mute, lineHeight: 1.25 }}>{artist}</div>
        </div>
        <PlayButton isPlaying={isPlaying} pending={pending} onClick={onPlayPause} size={34} onArt={onArt} />
      </div>
    );
  } else if (face === 'wide') {
    body = (
      <div key={trackAnimKey} className="flex items-center" style={{ flex: 1, minHeight: 0, padding: 16, gap: 18, ...anim }}>
        <Art src={art} ring={artRing} style={{ width: 'min(100cqh, 40cqw)', aspectRatio: '1 / 1' }} />
        <div className="flex flex-col justify-center" style={{ flex: 1, minWidth: 0, gap: 14 }}>
          <div className="flex flex-col" style={{ gap: 3, minWidth: 0 }}>
            <div style={{ ...clamp2, fontSize: '1.1rem', fontWeight: 650, color: ink, lineHeight: 1.2 }}>{title}</div>
            <div style={{ ...clip1, fontSize: '0.85rem', color: mute, lineHeight: 1.25 }}>{artist}</div>
          </div>
          <div className="flex items-center" style={{ gap: 12 }}>
            {skip('prev', onPrev)}
            <PlayButton isPlaying={isPlaying} pending={pending} onClick={onPlayPause} size={40} onArt={onArt} />
            {skip('next', onNext)}
          </div>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col" style={{ flex: 1, minHeight: 0, padding: 16, gap: 10 }}>
        <div key={trackAnimKey} className="flex flex-col items-center" style={{ flex: 1, minHeight: 0, gap: 10, ...anim }}>
          <div style={{ flex: 1, minHeight: 0, width: '100%', display: 'flex', justifyContent: 'center' }}>
            <Art src={art} ring={artRing} style={{ height: '100%', maxHeight: '100%', aspectRatio: '1 / 1' }} />
          </div>
          <div className="flex flex-col items-center" style={{ gap: 1, minWidth: 0, maxWidth: '100%' }}>
            <div style={{ ...clip1, maxWidth: '100%', fontSize: '0.9rem', fontWeight: 600, color: ink, lineHeight: 1.3 }}>{title}</div>
            <div style={{ ...clip1, maxWidth: '100%', fontSize: '0.75rem', color: mute, lineHeight: 1.3 }}>{artist}</div>
          </div>
        </div>
        <div className="flex items-center justify-center" style={{ gap: 12, flexShrink: 0 }}>
          {skip('prev', onPrev)}
          <PlayButton isPlaying={isPlaying} pending={pending} onClick={onPlayPause} size={40} onArt={onArt} />
          {skip('next', onNext)}
        </div>
      </div>
    );
  }

  return (
    <>
      {underlay}
      <div className="relative z-10 flex flex-col" style={{ flex: 1, minHeight: 0 }}>{body}</div>
    </>
  );
}
