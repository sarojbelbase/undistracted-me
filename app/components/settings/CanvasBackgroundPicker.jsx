/**
 * CanvasBackgroundPicker: shared curated photo grid + custom URL input.
 *
 * Rendered inside the canvas Appearance tab when the Background segment is set
 * to Photos (`canvasBg.type === 'photo'`) or Image link (`canvasBg.type ===
 * 'custom'`), and inside Focus Mode's Background section (which drives the
 * same `type` from its Photos / Image link options). Styled with `--w-*` tokens
 * so it follows light/dark mode. Its words are in copy/background.js.
 *
 * Two contracts are supported. Appearance keeps the original one:
 *
 *   type      'photo' | 'custom': which sub-panel to render
 *   value     current canvasBg object
 *   onChange  (nextCanvasBg) => void
 *
 * Focus Mode passes callbacks instead (value/onChange are omitted):
 *
 *   activePhotoId   active photo id, or null for the built-in default
 *   onSelectPhoto   (photo) => void            : photo selected (library is
 *                   re-ordered via jumpToPhotoById before this fires)
 *   showDefaultTile render the built-in "Default" tile first
 *   defaultTileLabel label under the built-in tile (default "Default")
 *   onApplyDefault  () => void                 : built-in default chosen
 *   allowDelete     show a per-photo remove control
 *   onDeletePhoto   (photoId) => void          : photo removed (library is
 *                   mutated via deletePhoto before this fires)
 *   onExtractColor  (photoId, color) => void   : dominant color extracted
 *   initialUrl      pre-filled custom URL (Focus Mode's saved URL)
 *   onApplyCustom   (url) => void              : custom URL applied
 *   onClearCustom   () => void                 : custom URL cleared
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { Link45deg, CheckLg, XLg } from '../../icons';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import bgImage from '../../assets/img/bg.webp';
import {
  getPhotoLibrary,
  downloadCuratedPhotos,
  deletePhoto,
  jumpToPhotoById,
  getThumbUrl,
} from '../../utilities/photos';
import { extractColorFromImage } from '../../utilities/favicon';
import { background as words } from './copy/background';

// ─── URL validation (mirrors Focus Mode's Background.jsx) ──────────────────────

const VALID_HTTPS = /^https:\/\/.+/i;
const VALID_EXT = /^https:\/\/.+\.(jpg|jpeg|png|webp|gif|avif|svg)(\?.*)?$/i;
const classifyUrl = (raw) => {
  const s = raw.trim();
  if (!s) return { ok: false, hint: null };
  if (VALID_EXT.test(s)) return { ok: true, hint: null };
  if (VALID_HTTPS.test(s)) return { ok: true, hint: words.link.maybeNotImage };
  return { ok: false, hint: words.link.needsHttps };
};

// ─── Spinner ───────────────────────────────────────────────────────────────────

const Spinner = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none"
    style={{ animation: 'bpSpin 0.75s linear infinite', flexShrink: 0 }} aria-hidden>
    <circle cx="8" cy="8" r="6" stroke="var(--card-border)" strokeWidth="2.2" />
    <path d="M8 2 A6 6 0 0 1 14 8" stroke="var(--w-accent)" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

// ─── Active badge ──────────────────────────────────────────────────────────────

const ActiveBadge = () => (
  <>
    <div className="absolute inset-0 pointer-events-none"
      style={{ boxShadow: 'inset 0 0 0 2px var(--w-accent)', borderRadius: 'inherit' }} />
    <div className="absolute bottom-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full"
      style={{ background: 'var(--w-accent)', color: 'var(--w-accent-fg)', fontSize: 9, fontWeight: 700 }}>
      <CheckLg size={9} /><span>{words.inUse}</span>
    </div>
  </>
);

const photoMatchesUrl = (ph, url) =>
  !!url && (ph.regular === url || ph.url === url || ph.small === url || ph.thumb === url);

const photoUrl = (ph) => ph.regular || ph.url || ph.small || ph.thumb;

// ─── Curated photos grid ───────────────────────────────────────────────────────

// Holds its own `loaded` flag so a single image finishing load re-renders only
// that tile: not the whole grid. The previous grid-level `loadedIds` Set made
// every staggered lazy-load repaint all ~20 tiles, which is what made the panel
// feel laggy while scrolling.
//
// The delete control is a sibling of the tile <button> (not nested inside it)
// so the DOM stays valid HTML: no button-inside-button.
const PhotoTile = ({ photo, active, dimmed, onSelect, onExtractColor, onDelete }) => {
  const [loaded, setLoaded] = useState(false);
  const [color, setColor] = useState(photo.color || null);
  const thumbSrc = getThumbUrl(photo) || photo.small || photo.url || photo.regular;

  const handleLoad = (e) => {
    setLoaded(true);
    // Extract the dominant colour once (only when the cache has none) and hand
    // it to the consumer, which persists it. Runs lazily inside the shared tile
    // so both consumers get the colour placeholder for free.
    if (!photo.color && onExtractColor) {
      extractColorFromImage(e.currentTarget, (c) => {
        setColor(c);
        onExtractColor(photo.id, c);
      });
    }
  };

  return (
    <div className="relative rounded-lg overflow-hidden group" style={{ aspectRatio: '4/3' }}>
      <Button variant="bare"
        type="button"
        onClick={onSelect}
        aria-label={words.pick}
        aria-pressed={active}
        className="absolute inset-0 w-full h-full"
        style={{
          display: 'block',
          padding: 0,
          border: 'none',
          cursor: 'pointer',
          background: color || 'var(--panel-bg)',
          opacity: dimmed ? 0.55 : 1,
          transition: 'opacity 0.3s',
        }}
      >
        <img
          src={thumbSrc}
          alt=""
          aria-hidden
          decoding="async"
          loading="lazy"
          crossOrigin="anonymous"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          style={{
            filter: loaded ? 'none' : 'blur(10px)',
            transform: loaded ? 'scale(1)' : 'scale(1.1)',
            opacity: loaded ? 1 : 0.72,
            transition: 'filter 0.45s ease, transform 0.45s ease, opacity 0.3s ease',
          }}
          onLoad={handleLoad}
        />
        {!loaded && (
          <div className="absolute inset-0 pointer-events-none"
            style={{
              background: 'linear-gradient(90deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.10) 50%, rgba(255,255,255,0.04) 100%)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 1.4s ease-in-out infinite',
            }} />
        )}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150"
          style={{ background: 'rgba(0,0,0,0.28)' }}>
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold"
            style={{ background: 'rgba(0,0,0,0.55)', color: '#fff', backdropFilter: 'blur(4px)' }}>
            <CheckLg size={10} /> {words.pick}
          </span>
        </div>
        {active && <ActiveBadge />}
      </Button>
      {onDelete && (
        <Button variant="bare"
          type="button"
          onClick={onDelete}
          className="absolute top-1 right-1 z-10 w-4 h-4 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
          style={{ background: 'rgba(0,0,0,0.6)', color: '#fff', border: '1px solid transparent', cursor: 'pointer' }}
          aria-label={words.removePhoto}
        >
          <XLg size={7} />
        </Button>
      )}
    </div>
  );
};

const PhotoGrid = ({
  value,
  onChange,
  activePhotoId,
  onSelectPhoto,
  showDefaultTile = false,
  defaultTileLabel = words.defaultTile.label,
  onApplyDefault,
  allowDelete = false,
  onDeletePhoto,
  onExtractColor,
}) => {
  const [allPhotos, setAllPhotos] = useState(() => getPhotoLibrary());
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState(null);

  useEffect(() => {
    let alive = true;
    setFetching(true);
    setFetchError(null);
    downloadCuratedPhotos()
      .then((photos) => {
        if (!alive) return;
        if (photos?.length) {
          // `id` is stable across fetches (photo id), so keying by it keeps
          // browser image-cache + React reconciliation intact between opens. A
          // random per-fetch `_uid` was remounting every tile (re-blurring and
          // re-extracting colours on every open).
          setAllPhotos(photos);
        } else if (!getPhotoLibrary().length) {
          setFetchError(words.loadFailed);
        }
      })
      .catch(() => {
        if (alive && !getPhotoLibrary().length) setFetchError(words.loadFailedOther);
      })
      .finally(() => { if (alive) setFetching(false); });
    return () => { alive = false; };
  }, []);

  // Focus Mode supplies the active id explicitly; Appearance derives it from
  // the persisted canvasBg shape.
  const activeId = activePhotoId !== undefined
    ? activePhotoId
    : (value?.type === 'photo' ? value.photoId : null);

  const handleSelect = (id) => {
    const photo = allPhotos.find((p) => p.id === id);
    if (!photo) return;
    if (onSelectPhoto) {
      jumpToPhotoById(id, photo);
      onSelectPhoto(photo);
      return;
    }
    onChange?.({
      type: 'photo',
      url: photoUrl(photo) || null,
      photoId: photo.id,
      color: photo.color || null,
    });
  };

  const handleDelete = (id) => {
    deletePhoto(id);
    setAllPhotos((prev) => prev.filter((p) => p.id !== id));
    onDeletePhoto?.(id);
  };

  return (
    <div className="flex flex-col gap-2">
      {fetching && (
        <div style={{ height: 3, borderRadius: 2, overflow: 'hidden', background: 'var(--panel-bg)' }}>
          <div style={{
            height: '100%', borderRadius: 2, width: '40%', background: 'var(--w-accent)',
            animation: 'bpIndeterminate 1.4s cubic-bezier(0.4,0,0.6,1) infinite',
          }} />
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5 overflow-y-auto"
        style={{ maxHeight: 220, scrollbarWidth: 'none', pointerEvents: fetching ? 'none' : undefined }}>
        {showDefaultTile && (
          <Button variant="bare"
            type="button"
            onClick={onApplyDefault}
            aria-label={words.defaultTile.aria}
            aria-pressed={activeId === null}
            className="relative rounded-lg overflow-hidden cursor-pointer group"
            style={{ aspectRatio: '4/3', display: 'block', padding: 0, border: 'none' }}
          >
            <img src={bgImage} alt="" aria-hidden decoding="async" className="w-full h-full object-cover" />
            <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-150"
              style={{ background: 'rgba(0,0,0,0.28)' }} />
            {activeId === null && <ActiveBadge />}
            <div className="absolute bottom-1 left-1 pointer-events-none">
              <span className="text-[8px] font-bold uppercase px-1.5 py-0.5 rounded"
                style={{ background: 'rgba(0,0,0,0.52)', color: '#fff', letterSpacing: '0.06em' }}>
                {defaultTileLabel}
              </span>
            </div>
          </Button>
        )}
        {allPhotos.map((ph) => (
          <PhotoTile
            key={ph.id}
            photo={ph}
            active={activeId != null && (ph.id === activeId || photoMatchesUrl(ph, value?.url))}
            dimmed={fetching}
            onSelect={() => handleSelect(ph.id)}
            onExtractColor={onExtractColor}
            onDelete={allowDelete ? () => handleDelete(ph.id) : undefined}
          />
        ))}
        {fetching && allPhotos.length === 0 && Array.from({ length: 6 }).map((_, i) => (
          <div key={`shimmer-slot-${i}`} className="relative rounded-lg overflow-hidden"
            style={{ aspectRatio: '4/3', background: 'var(--panel-bg)' }}>
            <div className="absolute inset-0" style={{
              background: 'linear-gradient(90deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.10) 50%, rgba(255,255,255,0.04) 100%)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 1.4s ease-in-out infinite',
            }} />
          </div>
        ))}
      </div>
      {fetchError && (
        <p className="text-[10px] font-medium text-center px-2 py-1.5 rounded-lg"
          style={{ background: 'var(--w-danger-bg)', color: 'var(--w-danger)', border: '1px solid var(--w-danger-border)' }}>
          {fetchError}
        </p>
      )}
    </div>
  );
};

// ─── Custom URL panel ──────────────────────────────────────────────────────────

const UrlVerifySuffix = ({ status }) => {
  if (status === 'ok') return <CheckLg size={12} style={{ color: 'var(--w-success)', marginRight: 4, flexShrink: 0 }} />;
  if (status === 'checking') return <span style={{ marginRight: 4 }}><Spinner size={12} /></span>;
  return null;
};

const CustomUrlPanel = ({ value, onChange, initialUrl, onApplyCustom, onClearCustom }) => {
  // Focus Mode supplies initialUrl; Appearance falls back to the persisted
  // canvasBg shape.
  const initUrl = initialUrl ?? value?.url ?? '';

  const [text, setText] = useState(initUrl);
  const [status, setStatus] = useState('idle');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const inputRef = useRef(null);
  const verifyTimerRef = useRef(null);
  const verifyImgRef = useRef(null);

  useEffect(() => {
    // Not while the keyboard is moving along the choices: it would be pulled away.
    const t = setTimeout(() => {
      if (!document.activeElement?.matches?.(':focus-visible')) inputRef.current?.focus();
    }, 80);
    return () => clearTimeout(t);
  }, []);

  // Clear any in-flight verification (5s timeout + image load) on unmount so its
  // handlers can't setState after the panel is gone.
  useEffect(() => () => {
    clearTimeout(verifyTimerRef.current);
    if (verifyImgRef.current) verifyImgRef.current.src = '';
  }, []);

  const { ok: syntaxOk, hint } = classifyUrl(text);

  const verify = useCallback(() => {
    const url = text.trim();
    if (!classifyUrl(url).ok) { setErrorMsg(words.link.empty); setStatus('error'); return; }
    setStatus('checking'); setPreviewUrl(null); setErrorMsg('');
    const img = new globalThis.Image();
    verifyImgRef.current = img;
    img.crossOrigin = 'anonymous';
    const timeout = setTimeout(() => { img.src = ''; setPreviewUrl(url); setStatus('ok'); }, 5000);
    verifyTimerRef.current = timeout;
    img.onload = () => { clearTimeout(timeout); setPreviewUrl(url); setStatus('ok'); };
    img.onerror = () => { clearTimeout(timeout); setPreviewUrl(url); setStatus('ok'); setErrorMsg(words.link.loadFailed); };
    img.src = url;
  }, [text]);

  const handleApply = () => {
    const url = text.trim();
    if (!url || !classifyUrl(url).ok) return;
    if (onApplyCustom) onApplyCustom(url);
    else onChange?.({ type: 'custom', url });
  };
  const handleClear = () => {
    setText('');
    setPreviewUrl(null);
    setStatus('idle');
    if (onClearCustom) onClearCustom();
    else onChange?.({ type: 'solid', orbId: null });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <label className="text-xs font-semibold" style={{ color: 'var(--w-ink-3)' }} htmlFor="canvasBgUrlInput">
          {words.link.label}
        </label>
        <div className="flex gap-2 items-center">
          <div className="flex-1">
            <Input pill ref={inputRef} id="canvasBgUrlInput" name="canvasBgUrlInput" type="url" value={text}
              onChange={(e) => { setText(e.target.value); setStatus('idle'); setPreviewUrl(null); setErrorMsg(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) verify(); }}
              placeholder={words.link.placeholder}
              autoComplete="off" spellCheck={false}
              icon={<Link45deg size={13} />}
              suffix={<UrlVerifySuffix status={status} />}
            />
          </div>
          <Button onClick={verify} disabled={!syntaxOk || status === 'checking'} variant="secondary" size="sm">
            {words.link.check}
          </Button>
        </div>
        {/* Only before a check: the hint asks for one. */}
        {status === 'idle' && hint && !errorMsg && <p className="text-xs" style={{ color: 'var(--w-ink-5)' }}>{hint}</p>}
        {errorMsg && <p className="text-xs font-medium" style={{ color: 'var(--w-danger)' }}>{errorMsg}</p>}
      </div>
      {previewUrl && (
        <div className="w-full rounded-xl overflow-hidden" style={{ aspectRatio: '16/9', background: 'var(--panel-bg)' }}>
          <img src={previewUrl} alt={words.link.previewAlt} className="w-full h-full object-cover" style={{ opacity: status === 'ok' ? 1 : 0.5 }} />
        </div>
      )}
      <div className="flex gap-2">
        {!!initUrl && (
          <Button onClick={handleClear} variant="secondary" size="sm" style={{ flex: 1 }}>
            {words.link.remove}
          </Button>
        )}
        <Button onClick={handleApply} disabled={!text.trim() || !syntaxOk} variant="primary" size="sm" style={{ flex: 1 }}>
          {words.link.use}
        </Button>
      </div>
    </div>
  );
};

// ─── Main export ───────────────────────────────────────────────────────────────

export const CanvasBackgroundPicker = ({ type, value, onChange, ...rest }) =>
  type === 'custom'
    ? <CustomUrlPanel value={value} onChange={onChange} {...rest} />
    : <PhotoGrid value={value} onChange={onChange} {...rest} />;
