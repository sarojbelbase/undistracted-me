/**
 * Decides which layers are on screen while the background changes. No React.
 *
 * What is on screen stays until the next scene is ready to paint, then the next
 * one fades in above it and the old layer goes. At most two layers at a time:
 * whatever is chosen during a fade waits for its end, and only the last choice
 * counts.
 *
 * A layer is { id, key, kind, on, url, src, ... }. `on` false: in the page but
 * not visible yet. The view calls `painted(id)` once it can be shown and
 * `faded(id)` once it covers the one below.
 */
import { openWallpaper } from '../../utilities/wallpaperFile';
import { sceneKey } from '../../utilities/wallpaper';

/** The end of a fade can go unreported, in a tab that was hidden meanwhile. */
const LATE_MS = 1000;

/** What the first paint shows: the scene, or a stand-in for a picture. */
export const firstLayer = (scene) => (scene.kind === 'image'
  ? { id: 0, key: `preview:${scene.url}`, kind: 'preview', on: true, url: scene.url, thumb: scene.thumb }
  : { id: 0, key: scene.kind, kind: scene.kind, on: true });

/**
 * @param {Object} firstScene
 * @param {(layers: Object[]) => void} show
 * @param {(layer: Object) => number} fadeMs how long this layer takes to fade in
 */
export function createStage(firstScene, show, fadeMs) {
  let layers = [firstLayer(firstScene)];
  let wanted = firstScene;
  let loading = null; // { key, scene, file, src }
  let fading = null;
  let timer = 0;
  let count = 0;

  const commit = (next) => {
    layers = next;
    show(next);
  };
  const add = (layer) => {
    count += 1;
    fading = { ...layer, id: count, on: false };
    commit([...layers, fading]);
  };
  const place = () => {
    if (fading || !loading?.src) return;
    const { key, scene, file, src } = loading;
    loading = null;
    add({ ...scene, key, src, file });
  };

  function update() {
    const key = sceneKey(wanted);
    if (loading && loading.key !== key) {
      loading.file.close();
      loading = null;
    }
    if (loading || (fading ?? layers.at(-1)).key === key) return;
    if (wanted.kind !== 'image') {
      if (!fading) add({ key, kind: wanted.kind });
      return;
    }
    const mine = { key, scene: wanted, file: openWallpaper(wanted.url), src: null };
    loading = mine;
    mine.file.ready.then((src) => {
      if (loading !== mine) return;
      mine.src = src;
      place();
    });
  }

  const settle = () => {
    clearTimeout(timer);
    layers.slice(0, -1).forEach((layer) => layer.file?.close());
    fading = null;
    commit(layers.slice(-1));
    place();
    update();
  };

  return {
    /** `cut`: another view was opened, so nothing on screen is worth keeping. */
    want(scene, { cut = false } = {}) {
      wanted = scene;
      if (cut && layers.at(-1).key !== sceneKey(scene)) {
        clearTimeout(timer);
        layers.forEach((layer) => layer.file?.close());
        fading = null;
        count += 1;
        commit([{ ...firstLayer(scene), id: count }]);
      }
      update();
    },
    /** The layer is decoded and in the page: let it appear. */
    painted(id) {
      if (fading?.id !== id || fading.on) return;
      fading = { ...fading, on: true };
      commit([...layers.slice(0, -1), fading]);
      const ms = fadeMs(layers.at(-2));
      // A busy page starts the fade late, so the clock alone would take the old
      // layer away under a half visible new one.
      timer = setTimeout(settle, ms && ms + LATE_MS);
    },
    faded(id) {
      if (fading?.id === id && fading.on) settle();
    },
    dispose() {
      clearTimeout(timer);
      loading?.file.close();
      layers.forEach((layer) => layer.file?.close());
      loading = null;
      fading = null;
    },
  };
}
