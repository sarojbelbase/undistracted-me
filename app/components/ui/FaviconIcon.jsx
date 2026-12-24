import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  buildFaviconSources,
  faviconCache,
  cacheFavicon,
  getHostname,
  getDefaultName,
  isReadable,
  readFill,
} from '../../utilities/favicon';
import { useOnline } from '../../hooks/useOnline';
import { FAVICON_TEXT_SHADOW } from '../../theme/canvas';
import { mono } from '../../theme/mono';
import { isOnline } from '../../utilities/online';

/**
 * Unified favicon component used by bookmarks and quickAccess widgets.
 *
 * Props:
 *   url        {string}  : full or protocol-relative URL
 *   size       {number}  : pixel dimension for the image (default 40)
 *   onColor    {fn}      : called with the fill the icon stands out on ('#rrggbb',
 *                          utilities/iconFill.js), or null when it cannot be read
 *   onSettled  {fn}      : called when image loads OR falls back to letter (quickAccess shimmer)
 *   iconMode   {string}  : 'favicon' (default) | 'letter' (bookmarks letter mode)
 *   inTile     {bool}    : the icon sits inside an IconTile: the loading plate
 *                          is transparent and the letter fallback is ink only,
 *                          with no plate of its own. Default false, so existing
 *                          callers (bookmarks, quick access) are untouched.
 */
export const FaviconIcon = ({
  url,
  size = 40,
  onColor,
  onSettled,
  iconMode = 'favicon',
  inTile = false,
}) => {
  const hostname = getHostname(url);
  const [idx, setIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const sources = useMemo(() => buildFaviconSources(url), [url]);
  const letter = getDefaultName(url).charAt(0).toUpperCase();
  const imgRef = useRef(null);

  useEffect(() => { setIdx(0); setLoaded(false); }, [url]);

  // A letter that only stands in for a lost connection makes room when it is back.
  const online = useOnline();
  useEffect(() => {
    if (online) setIdx((i) => (sources[i] === '' ? 0 : i));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  // Every hook runs before the early returns below: their order must not
  // change when the icon falls back to a letter.
  const src = sources[idx];

  const handleLoaded = useCallback((imgEl) => {
    setLoaded(true);
    cacheFavicon(hostname, src);
    onSettled?.();
    onColor?.(readFill(url, imgEl));
  }, [url, hostname, src, onSettled, onColor]);

  // Images served from the HTTP cache can fire their native `load` event before
  // React/Preact attaches `onLoad`, so `onLoad` never runs and the icon stays a
  // shimmer forever. Re-check `img.complete` on mount / src change and reveal.
  useEffect(() => {
    const img = imgRef.current;
    if (img && !loaded && img.complete && img.naturalWidth > 0) {
      handleLoaded(img);
    }
  }, [src, loaded, handleLoaded]);

  // Letter mode: no network fetch; design-system accent colour.
  if (iconMode === 'letter') {
    return (
      <span
        className="font-black select-none"
        style={{
          fontSize: Math.round(size * 0.58) + 'px',
          color: mono('var(--w-accent-fg)'),
          lineHeight: 1,
          letterSpacing: '-0.02em',
          textShadow: FAVICON_TEXT_SHADOW,
        }}
      >
        {letter}
      </span>
    );
  }

  // Letter fallback: all network sources exhausted.
  if (src === '') {
    return (
      <LetterFallback
        hostname={hostname}
        letter={letter}
        size={size}
        onSettled={onSettled}
        inTile={inTile}
      />
    );
  }

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {!loaded && (
        <div
          className={`absolute inset-0${inTile ? '' : ' rounded-lg'}`}
          style={{ backgroundColor: inTile ? 'transparent' : 'var(--panel-bg)' }}
        >
          {/* Offline the icon may still be in the browser's cache, but nobody waits for it. */}
          {online ? null : (
            <span className="flex h-full items-center justify-center font-bold select-none" style={letterStyle(size, inTile)}>
              {letter}
            </span>
          )}
        </div>
      )}
      <img
        ref={imgRef}
        key={src}
        crossOrigin={isReadable(src) ? 'anonymous' : undefined}
        src={src}
        alt=""
        style={{ width: size, height: size, opacity: loaded ? 1 : 0, transition: 'opacity 0.15s' }}
        className="rounded-lg object-contain shrink-0"
        onLoad={(e) => handleLoaded(e.currentTarget)}
        onError={() => setIdx((i) => i + 1)}
      />
    </div>
  );
};

const letterStyle = (size, inTile) => ({
  fontSize: Math.round(size * 0.5) + 'px',
  color: inTile ? 'var(--w-favicon-ink)' : 'var(--w-ink-2)',
  lineHeight: 1,
});

// Separated so the useEffect for onSettled fires correctly without inline render side-effects.
const LetterFallback = ({ hostname, letter, size, onSettled, inTile = false }) => {
  useEffect(() => {
    if (isOnline() && !faviconCache.has(hostname)) cacheFavicon(hostname, '');
    onSettled?.();
  }, [hostname, onSettled]);

  return (
    <span
      className="font-bold select-none"
      style={letterStyle(size, inTile)}
    >
      {letter}
    </span>
  );
};
