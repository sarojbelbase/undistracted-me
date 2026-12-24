/**
 * Everything behind the page: plain, motion or a picture, for the widgets and
 * for Focus Mode. App mounts it once, below both, so opening Focus Mode with the
 * same photo changes nothing on screen.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import bgImage from '../../assets/img/bg.webp';
import { useSettingsStore } from '../../store';
import { useWallpaperStore } from '../../store/useWallpaperStore';
import { findPhoto } from '../../utilities/photos';
import { photoBg, sceneFor, sceneKey } from '../../utilities/wallpaper';
import { lookOf } from '../../utilities/wallpaperLook';
import { OrbBackground } from '../ui/OrbBackground';
import { glassVars } from './glass';
import { createStage, firstLayer } from './stage';

const WallpaperStatus = lazy(() => import('./WallpaperStatus').then((m) => ({ default: m.WallpaperStatus })));
/** A saved photo is on screen before this, and then there is nothing to tell. */
const TELL_AFTER_MS = 300;

const FADE_MS = 500;
/** From the plain ground of a first paint to its photo. */
const FIRST_MS = 240;

const calm = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const fadeMs = (from) => {
  if (calm()) return 0;
  return from?.kind === 'preview' ? FIRST_MS : FADE_MS;
};

const Layer = ({ layer, from, onPainted, onFaded, solid, orb, standIn }) => {
  const { id, kind, on, url, src } = layer;
  const img = useRef(null);

  useEffect(() => {
    if (on) return undefined;
    let raf = 0;
    let gone = false;
    // Two frames: the layer has to be in the page at 0 before it can fade in.
    const next = () => {
      if (gone) return;
      raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => onPainted(id)); });
    };
    if (img.current?.decode) img.current.decode().then(next, next);
    else next();
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const fade = {
    onTransitionEnd: (e) => { if (e.target === e.currentTarget) onFaded(id); },
    style: { opacity: on ? 1 : 0, transitionDuration: `${fadeMs(from)}ms` },
  };

  if (kind === 'image') {
    return <img ref={img} src={src} alt="" draggable={false} data-url={url} className="um-wallpaper__layer" {...fade} />;
  }
  const ground = kind === 'orb' ? orb.page : solid;
  return (
    <div className="um-wallpaper__layer" {...fade} style={{ ...fade.style, background: standIn ? `url("${bgImage}") center / cover` : ground }}>
      {kind === 'orb' && !standIn && <OrbBackground zIndex={0} rgb={orb.rgb} isDark={orb.isDark} />}
    </div>
  );
};

/** The pill, only when there is something to tell. */
const Status = ({ url, view }) => {
  const load = useWallpaperStore((s) => (url ? s.loads[url] : undefined));
  const [firstUrl] = useState(url);
  const busy = !!load;
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (!busy) return undefined;
    const id = setTimeout(() => setDue(true), TELL_AFTER_MS);
    return () => {
      clearTimeout(id);
      setDue(false);
    };
  }, [busy, url]);
  // A new tab without internet is not news. A photo you just picked is.
  if (!load || !due || (load.offline && url === firstUrl)) return null;
  return (
    <Suspense fallback={null}>
      <WallpaperStatus key={url} url={url} load={load} view={view} />
    </Suspense>
  );
};

/** An old choice of which only the id is known (see focusBgFromOldKeys). */
const useLostPhoto = (view) => {
  const focusBg = useSettingsStore((s) => s.focusBg);
  const lost = view === 'focus' && focusBg?.type === 'photo' && !focusBg.url ? focusBg.photoId : null;
  useEffect(() => {
    if (!lost) return undefined;
    let alive = true;
    findPhoto(lost).then((photo) => {
      if (alive && photo) useSettingsStore.getState().setFocusBg(photoBg(photo));
    });
    return () => { alive = false; };
  }, [lost]);
};

/**
 * Focus Mode is a picture: where the chosen one did not arrive and nothing else
 * is up, the bundled one stands in. It stays on the lower layer until the chosen
 * one has faded in over it.
 * @param {Object} scene the one wanted
 * @param {Object} layer the lowest one on screen
 * @returns {number | null} its id, when it shows the bundled picture
 */
const useStandIn = (view, scene, layer) => {
  // Under the wanted photo there is no picture yet, or only a plain ground.
  const waiting = view === 'focus' && layer.kind !== 'image' && layer.key !== sceneKey(scene);
  const failed = useWallpaperStore((s) => waiting && scene.kind === 'image' && s.loads[scene.url]?.phase === 'failed');
  // Kept through Try again, which says `downloading` once more.
  const [kept, setKept] = useState(null);
  useEffect(() => {
    if (failed) setKept(layer.id);
  }, [failed, layer.id]);
  return waiting && (failed || kept === layer.id) ? layer.id : null;
};

/** Gives the cards of the glass style their picture. */
const useGlass = (layer, { view, isDark, solid, page }) => {
  const glass = useSettingsStore((s) => s.cardStyle === 'glass');
  const { kind, url, src } = layer;
  useLayoutEffect(() => {
    const root = document.documentElement.style;
    if (glass) {
      const vars = glassVars({ kind, src }, url ? lookOf(url) : null, { view, isDark, solid, page });
      for (const [name, value] of Object.entries(vars)) root.setProperty(`--glass-${name}`, value);
    }
    return () => {
      for (const name of ['src', 'pic', 'bar']) root.removeProperty(`--glass-${name}`);
    };
  }, [glass, kind, url, src, view, isDark, solid, page]);
};

/**
 * @param {{ view: 'canvas' | 'focus', bg: { solidBg, focusSolidBg, orbPageBg, bgOrbRgb }, isDark: boolean }} props
 *   `bg` comes from useCanvasBg
 */
export const Wallpaper = ({ view, bg, isDark }) => {
  const canvasBg = useSettingsStore((s) => s.canvasBg);
  const focusBg = useSettingsStore((s) => s.focusBg);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const scene = sceneFor({ canvasBg, focusBg, cardStyle }, view);
  const key = sceneKey(scene);
  useLostPhoto(view);

  const [layers, setLayers] = useState(() => [firstLayer(scene)]);
  const stage = useRef(null);
  const shownView = useRef(view);

  useLayoutEffect(() => {
    stage.current ??= createStage(scene, setLayers, fadeMs);
    stage.current.want(scene, { cut: shownView.current !== view });
    shownView.current = view;
    // `key` is everything about a scene that can be seen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, view]);
  useEffect(() => () => {
    stage.current?.dispose();
    stage.current = null;
  }, []);

  // Focus Mode reads this to pick text colors that suit the photo.
  const onTop = layers.findLast((layer) => layer.on);
  const standIn = useStandIn(view, scene, layers[0]);
  const top = onTop.id === standIn ? { kind: 'image', url: bgImage, src: bgImage, bundled: true } : onTop;
  const shownUrl = top.kind === 'image' ? top.url : null;
  useEffect(() => {
    const { url, src, thumb, bundled } = top;
    useWallpaperStore.getState().setShown(shownUrl ? { url, src, thumb, bundled } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownUrl]);

  const colors = {
    solid: view === 'focus' ? bg.focusSolidBg : bg.solidBg,
    orb: { page: bg.orbPageBg, rgb: bg.bgOrbRgb, isDark },
  };
  useGlass(top, { view, isDark, solid: colors.solid, page: bg.orbPageBg });

  return (
    <>
      <div className="um-wallpaper" aria-hidden="true">
        {layers.map((layer, i) => (
          <Layer
            key={layer.id}
            layer={layer}
            from={layers[i - 1]}
            standIn={layer.id === standIn}
            onPainted={(id) => stage.current?.painted(id)}
            onFaded={(id) => stage.current?.faded(id)}
            {...colors}
          />
        ))}
      </div>
      <Status url={scene.url} view={view} />
    </>
  );
};

/**
 * For Note Mode, which shows no wallpaper: only the frosted copy of it, that the
 * glass style writes on. Same props as Wallpaper.
 */
export const NoteGlass = ({ bg, isDark }) => {
  const canvasBg = useSettingsStore((s) => s.canvasBg);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const scene = sceneFor({ canvasBg, cardStyle }, 'canvas');
  useGlass(scene, { view: 'canvas', isDark, solid: bg.solidBg, page: bg.orbPageBg });
  return null;
};
