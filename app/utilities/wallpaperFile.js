/**
 * Gets a background picture ready to paint.
 *
 * `openWallpaper(url)` answers once the picture is downloaded, sized to the
 * screen and decoded, so whoever shows it can fade it in at once. Everyone who
 * asks for the same address shares one download. `close()` it when it is off
 * screen: with nobody left the download stops and its memory is given back.
 *
 * A copy is saved on this device, so the next tab opens it without the network.
 * How far it is, and whether it failed, is in useWallpaperStore.
 */
import { useSettingsStore } from '../store/useSettingsStore';
import { useWallpaperStore } from '../store/useWallpaperStore';
import { isOnline, isOfflineError, netFetch, subscribeOnline } from './online';
import { PHOTO_HOST } from './photos';
import { sceneFor } from './wallpaper';
import { lookOf, rememberLook } from './wallpaperLook';

const SAVED = 'um_wallpapers';
const KEEP = 10;
const MAX_WIDTH = 2560;

const files = new Map(); // url → { url, users, stop, src, made, img, ready, done }

const say = (url, load) => useWallpaperStore.getState().setLoad(url, load);

/** Our own files and data: addresses need no download. */
const isLocal = (url) => {
  try {
    const { protocol, origin } = new URL(url, location.href);
    return !/^https?:$/.test(protocol) || origin === location.origin;
  } catch {
    return true;
  }
};

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('Not a picture'));
  img.src = src;
});

// ─── Copies on this device ────────────────────────────────────────────────────

const saved = async (url) => {
  try {
    const hit = await (await caches.open(SAVED)).match(url);
    return hit ? await hit.blob() : null;
  } catch {
    return null; // no Cache Storage here: the browser's own cache has to do
  }
};

const save = async (url, blob) => {
  try {
    const cache = await caches.open(SAVED);
    await cache.put(url, new Response(blob, { headers: { 'content-type': blob.type } }));
    const settings = useSettingsStore.getState();
    const used = new Set([url, sceneFor(settings, 'canvas').url, sceneFor(settings, 'focus').url]);
    const all = await cache.keys(); // oldest first
    const spare = all.filter((req) => !used.has(req.url));
    await Promise.all(spare.slice(0, Math.max(0, all.length - KEEP)).map((req) => cache.delete(req)));
  } catch { /* the next tab downloads it again */ }
};

// ─── Download ─────────────────────────────────────────────────────────────────

/** @returns {Promise<Blob | null>} null when the site does not let us read the file */
async function download({ url, stop }) {
  say(url, { phase: 'downloading', progress: null });
  let res;
  try {
    res = await netFetch(url, { signal: stop.signal }, { anySite: new URL(url).host !== PHOTO_HOST });
  } catch (err) {
    if (stop.signal.aborted || isOfflineError(err)) throw err;
    return null;
  }
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok || (type && !/^(image\/|application\/octet-stream|binary\/)/.test(type))) throw new Error('Not a picture');

  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body?.getReader?.();
  if (!reader) return res.blob();
  const parts = [];
  let size = 0;
  let last = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    const progress = total >= size ? Math.floor((size / total) * 100) : null;
    if (progress !== last) {
      last = progress;
      say(url, { phase: 'downloading', progress });
    }
  }
  return new Blob(parts, { type: type.split(';')[0] });
}

/** A photo is often 5000 px wide. Keep what this screen can show. */
async function fitToScreen(blob) {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(blob.type)) return blob;
  const src = URL.createObjectURL(blob);
  try {
    const { naturalWidth: w, naturalHeight: h } = await loadImage(src);
    const covers = Math.max(screen.width, (screen.height * w) / h) * (devicePixelRatio || 1);
    const width = Math.round(Math.min(MAX_WIDTH, Math.max(1280, covers)));
    if (w <= width) return blob;
    const bitmap = await createImageBitmap(blob, {
      resizeWidth: width, resizeHeight: Math.round((width * h) / w), resizeQuality: 'high',
    });
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();
    // Only JPEG is sure to have no see-through parts.
    const type = blob.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    return await canvas.convertToBlob({ type, quality: 0.9 });
  } catch {
    return blob; // it still shows, only larger than needed
  } finally {
    URL.revokeObjectURL(src);
  }
}

// ─── One picture ──────────────────────────────────────────────────────────────

const release = (file) => {
  if (file.made) URL.revokeObjectURL(file.src);
  file.made = false;
  file.img = null;
};

async function load(file) {
  const { url, stop } = file;
  const gone = () => stop.signal.aborted;
  try {
    // Asking again for a file we may not read only puts an error in the console.
    if (isLocal(url) || lookOf(url) === '') file.src = url;
    else {
      let blob = await saved(url);
      if (gone()) return;
      if (!blob) {
        blob = await download(file);
        if (gone()) return;
        if (blob) {
          say(url, { phase: 'applying' });
          blob = await fitToScreen(blob);
          if (gone()) return;
        }
      }
      if (blob) {
        file.blob = blob;
        file.src = URL.createObjectURL(blob);
        file.made = true;
      } else file.src = url; // shown by address, with no progress to tell
    }
    const img = await loadImage(file.src);
    if (gone()) return;
    if (file.made) say(url, { phase: 'applying' });
    await img.decode?.().catch(() => {});
    if (gone()) return;
    if (file.blob) save(url, file.blob);
    file.blob = null;
    file.img = img; // keeps it decoded until the layer that shows it is painted
    file.failed = false;
    rememberLook(url, img);
    say(url, null);
    file.done(file.src);
  } catch (err) {
    release(file);
    if (gone()) return;
    file.failed = true;
    say(url, { phase: 'failed', offline: isOfflineError(err) || !isOnline() });
  }
}

/**
 * @param {string} url
 * @returns {{ ready: Promise<string>, close: () => void }} `ready` gives the
 *   address to paint. It never rejects: a failure shows in the store, and trying
 *   again (or the internet coming back) can still make it ready.
 */
export function openWallpaper(url) {
  let file = files.get(url);
  if (!file) {
    file = { url, users: 0, stop: new AbortController() };
    file.ready = new Promise((resolve) => { file.done = resolve; });
    files.set(url, file);
    load(file);
  }
  file.users += 1;
  let open = true;
  return {
    ready: file.ready,
    close() {
      if (!open) return;
      open = false;
      file.users -= 1;
      if (file.users) return;
      files.delete(url);
      file.stop.abort();
      release(file);
      say(url, null);
    },
  };
}

/** Someone pressed Try again. */
export function retryWallpaper(url) {
  const file = files.get(url);
  if (!file?.failed) return;
  file.failed = false;
  load(file);
}

subscribeOnline(() => {
  if (isOnline()) for (const url of files.keys()) retryWallpaper(url);
});
