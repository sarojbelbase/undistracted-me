import { create } from 'zustand';

/**
 * What the background is doing right now, for the page and for the photo picker.
 * Nothing here is stored: the choice itself is a setting (utilities/wallpaper.js).
 *
 *   loads  by address: { phase: 'downloading' | 'applying' | 'failed', progress, offline }
 *          `progress` is 0 to 100, or null when the server does not say how big it is
 *   shown  the picture on screen: { url, src, thumb, bundled } or null
 */
export const useWallpaperStore = create((set) => ({
  loads: {},
  shown: null,

  /** `load` null: ready, or nobody is waiting for it any more. */
  setLoad: (url, load) => set(({ loads }) => {
    if (!load && !loads[url]) return {};
    const { [url]: _was, ...rest } = loads;
    return { loads: load ? { ...rest, [url]: load } : rest };
  }),
  setShown: (shown) => set({ shown }),
}));
