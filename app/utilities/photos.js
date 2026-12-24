/**
 * The list of photos you can pick as a background, from our own server.
 *
 * Only the list: which one is chosen is a setting (see wallpaper.js), so nothing
 * here can show another photo than the one that was picked.
 */
import { API_BASE_URL } from '../constants/env.js';
import { netFetch } from './online';

const PHOTOS_API_URL = import.meta.env.VITE_PHOTOS_API_URL
  || `${API_BASE_URL}/photos/curated`;

const CACHE_KEY = 'fm_photos_cache';
/** Where the photos themselves live. */
export const PHOTO_HOST = 'media.undistracted.me';

const FIELDS = ['id', 'regular', 'url', 'thumb', 'small', 'author', 'authorUrl'];
const keepFields = (photo) =>
  Object.fromEntries(FIELDS.filter((k) => photo[k] !== undefined).map((k) => [k, photo[k]]));

/** The small version for a tile: the photo itself is 2 to 6 MB. */
export const getThumbUrl = (photo) => photo?.thumb || photo?.small || photo?.regular || photo?.url || null;

/** The list from last time, so the picker opens with something in it. */
export const getPhotoLibrary = () => {
  try {
    const list = JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

/** Loads the list. Null when that fails, and the saved list stays. */
export const downloadCuratedPhotos = async () => {
  try {
    const res = await netFetch(PHOTOS_API_URL);
    if (!res.ok) return null;
    const photos = await res.json();
    if (!Array.isArray(photos) || photos.length === 0) return null;
    const list = photos.map(keepFields);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(list));
    } catch { /* storage is full: the list loads again next time */ }
    return list;
  } catch {
    return null;
  }
};

/** A photo by its id, from the saved list or else from the server. */
export const findPhoto = async (id) => {
  const byId = (list) => list?.find((p) => p.id === id);
  return byId(getPhotoLibrary()) ?? byId(await downloadCuratedPhotos()) ?? null;
};
