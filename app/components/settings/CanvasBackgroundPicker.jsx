/**
 * CanvasBackgroundPicker: the photos and the image link, for the background
 * behind the widgets (Appearance) and for Focus Mode's own.
 *
 *   type      'photo' | 'custom': which of the two to show
 *   value     the background setting (see utilities/wallpaper.js)
 *   onChange  (next) => void
 *
 * What is tapped is stored at once. The picker also asks for the file itself, so
 * the tile can tell how far it is, also when that background is not on screen.
 * Its words are in copy/background.js.
 */
import { useEffect, useRef, useState } from 'react';
import { CheckLg, ExclamationCircleFill, Link45deg, WifiOff } from '../../icons';
import bgImage from '../../assets/img/bg.webp';
import { PANEL, WALLPAPER } from '../../constants/copy';
import { useOnline } from '../../hooks/useOnline';
import { useWallpaperStore } from '../../store/useWallpaperStore';
import { downloadCuratedPhotos, getPhotoLibrary, getThumbUrl } from '../../utilities/photos';
import { photoBg } from '../../utilities/wallpaper';
import { openWallpaper, retryWallpaper } from '../../utilities/wallpaperFile';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Notice } from '../ui/Notice';
import { LoadBar } from '../wallpaper/LoadBar';
import { background as words } from './copy/background';

/** Three rows of four, the default photo among them. */
const FIRST_PAGE = 12;

const useLoad = (url) => useWallpaperStore((s) => (url ? s.loads[url] : undefined));

/** Holds the file that was just picked, for as long as the picker is open. */
const usePicked = () => {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!url) return undefined;
    const file = openWallpaper(url);
    return () => file.close();
  }, [url]);
  return setUrl;
};

/** The picture in use did not arrive. */
const FailedNotice = ({ url }) => {
  const load = useLoad(url);
  if (load?.phase !== 'failed') return null;
  if (load.offline) return <Notice role="status">{WALLPAPER.offlineHint}</Notice>;
  return (
    <Notice
      tone="danger"
      role="alert"
      action={<Button variant="soft" size="sm" onClick={() => retryWallpaper(url)}>{PANEL.retry}</Button>}
    >
      {WALLPAPER.failed}
    </Notice>
  );
};

// ─── Photos ───────────────────────────────────────────────────────────────────

const TileState = ({ load }) => {
  const { phase, progress = null, offline } = load;
  if (phase === 'failed') {
    const Icon = offline ? WifiOff : ExclamationCircleFill;
    return <span className="um-photos__state"><Icon size={14} aria-hidden="true" /></span>;
  }
  const label = WALLPAPER[phase];
  return (
    <span className="um-photos__state">
      <span aria-hidden="true">{phase === 'downloading' && progress !== null ? `${progress}%` : label.split(' ')[0]}</span>
      <LoadBar label={label} progress={phase === 'applying' ? 100 : progress} />
    </span>
  );
};

const Tile = ({ name, src, url, active, caption, onPick }) => {
  const load = useLoad(active ? url : null);
  const [loaded, setLoaded] = useState(false);
  return (
    <Button variant="bare" className="um-photos__tile" aria-label={name} aria-pressed={active} onClick={onPick}>
      <img
        src={src}
        alt=""
        decoding="async"
        loading="lazy"
        draggable={false}
        style={{ opacity: loaded ? 1 : 0 }}
        onLoad={() => setLoaded(true)}
      />
      {caption && <span className="um-photos__caption" aria-hidden="true">{caption}</span>}
      {active && load && <TileState load={load} />}
      {active && !load && <span className="um-photos__check" aria-hidden="true"><CheckLg size={10} /></span>}
    </Button>
  );
};

const urlOf = (photo) => photoBg(photo).url;

const Photos = ({ value, onChange }) => {
  const [list, setList] = useState(getPhotoLibrary);
  const [state, setState] = useState('loading'); // loading | ready | failed
  const [all, setAll] = useState(false);
  const online = useOnline();
  const setPicked = usePicked();

  useEffect(() => {
    let alive = true;
    downloadCuratedPhotos().then((photos) => {
      if (!alive) return;
      if (photos) setList(photos);
      setState(photos ? 'ready' : 'failed');
    });
    return () => { alive = false; };
  }, [online]);

  const chosen = value?.type === 'photo' ? value : null;
  const isChosen = (photo) => !!chosen && (photo.id === chosen.photoId || urlOf(photo) === chosen.url);
  // Where the one in use stood when the picker opened. It leads when it would be
  // on a later page, and it stays put while you try others.
  const [first] = useState(chosen);
  const named = list.map((photo, i) => ({ photo, name: words.photoName(i + 1) }));
  const at = first ? named.findIndex(({ photo }) => photo.id === first.photoId || urlOf(photo) === first.url) : -1;
  if (first?.url && at < 0) {
    named.unshift({ photo: { id: first.photoId, regular: first.url, thumb: first.thumb }, name: words.photoName(named.length + 1) });
  } else if (at >= FIRST_PAGE - 1) named.unshift(...named.splice(at, 1));

  const tiles = all ? named : named.slice(0, FIRST_PAGE - 1);
  const pick = (photo) => {
    const next = photoBg(photo);
    if (chosen?.url === next.url) {
      retryWallpaper(next.url);
      return;
    }
    setPicked(next.url);
    onChange(next);
  };

  return (
    <div className="um-photos">
      {chosen && <FailedNotice url={chosen.url} />}
      <div className="um-photos__grid" role="group" aria-label={words.photos}>
        <Tile
          name={words.defaultTile.name}
          caption={words.defaultTile.label}
          src={bgImage}
          active={value?.type === 'default'}
          onPick={() => onChange({ type: 'default', url: null })}
        />
        {tiles.map(({ photo, name }) => (
          <Tile
            key={photo.id}
            name={name}
            src={getThumbUrl(photo)}
            url={chosen?.url}
            active={isChosen(photo)}
            onPick={() => pick(photo)}
          />
        ))}
        {!list.length && state === 'loading' && Array.from({ length: FIRST_PAGE - 1 }, (_, i) => (
          <span key={i} className="um-photos__tile" aria-hidden="true" />
        ))}
      </div>
      {named.length >= FIRST_PAGE && (
        <Button variant="ghost" size="sm" onClick={() => setAll(!all)}>
          {all ? words.showLess : words.showAll(named.length + 1)}
        </Button>
      )}
      {!list.length && state === 'failed' && (
        <Notice role="status">{online ? words.loadFailed : words.offline}</Notice>
      )}
    </div>
  );
};

// ─── Image link ───────────────────────────────────────────────────────────────

const Link = ({ value, onChange }) => {
  const used = value?.type === 'custom' ? value.url : null;
  const [text, setText] = useState(used ?? '');
  const input = useRef(null);
  const load = useLoad(used);
  const setPicked = usePicked();

  useEffect(() => {
    // Not while the keyboard is moving along the choices: it would be pulled away.
    const id = setTimeout(() => {
      if (!document.activeElement?.matches?.(':focus-visible')) input.current?.focus();
    }, 80);
    return () => clearTimeout(id);
  }, []);

  const url = text.trim();
  const ok = /^https:\/\/.+\..+/i.test(url);
  const use = () => {
    if (!ok) return;
    if (url === used) {
      retryWallpaper(url);
      return;
    }
    setPicked(url);
    onChange({ type: 'custom', url });
  };
  const busy = load && load.phase !== 'failed';

  return (
    <div className="um-photos">
      <div className="um-photos__link">
        <Input
          pill
          ref={input}
          type="url"
          name="backgroundLink"
          aria-label={words.link.label}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) use(); }}
          placeholder={words.link.placeholder}
          autoComplete="off"
          spellCheck={false}
          icon={<Link45deg size={13} />}
        />
        <Button variant="primary" size="sm" disabled={!ok || url === used} onClick={use}>
          {used && url === used ? words.link.inUse : words.link.use}
        </Button>
        {used && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setText('');
              onChange({ type: 'default', url: null });
            }}
          >
            {words.link.remove}
          </Button>
        )}
      </div>
      {url && !ok && <p className="w-caption">{words.link.needsHttps}</p>}
      {busy && (
        <div className="um-photos__link-state">
          <span className="w-caption">{WALLPAPER[load.phase]}</span>
          <LoadBar label={WALLPAPER[load.phase]} progress={load.phase === 'applying' ? 100 : load.progress} />
        </div>
      )}
      {used && <FailedNotice url={used} />}
    </div>
  );
};

export const CanvasBackgroundPicker = ({ type, ...rest }) => (type === 'custom' ? <Link {...rest} /> : <Photos {...rest} />);
