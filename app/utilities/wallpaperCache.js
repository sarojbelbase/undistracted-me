/**
 * The copies of background photos on this device (Cache Storage), as the page
 * and the service worker both know them.
 *
 * The page saves a photo sized to the screen (see wallpaperFile.js). When a tab
 * closes before it got that far, the worker saves the file as it came, marked
 * raw, and the next page sizes it on reading. No React, no stores.
 */
import { netFetch } from './online';
import { PHOTO_HOST } from './photos';

export const SAVED = 'um_wallpapers';
export const RAW_HEADER = 'x-um-raw';
export const PICTURE_TYPES = /^(image\/|application\/octet-stream|binary\/)/;

/** Downloads `url` and keeps it, unless a copy is already there. */
export async function saveRaw(url) {
  if (!/^https?:\/\//.test(url)) return;
  const cache = await caches.open(SAVED);
  if (await cache.match(url)) return;
  const res = await netFetch(url, undefined, { anySite: new URL(url).host !== PHOTO_HOST });
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok || !PICTURE_TYPES.test(type)) return;
  const blob = await res.blob();
  // The page may have saved a sized one while this was on its way.
  if (await cache.match(url)) return;
  await cache.put(url, new Response(blob, { headers: { 'content-type': type.split(';')[0], [RAW_HEADER]: '1' } }));
}
