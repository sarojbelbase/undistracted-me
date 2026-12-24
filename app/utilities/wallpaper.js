/**
 * What is behind the page: the one place that decides it, for the widgets and
 * for Focus Mode.
 *
 * The widget style has the first word: Solid paints its palette behind everything
 * and Retro has a plain ground of its own, in Focus Mode too. Otherwise two
 * settings hold it, both in the settings store:
 *   canvasBg   behind the widgets: { type: 'solid' | 'orb' | 'default' | 'photo' | 'custom', url, photoId, thumb }
 *   focusBg    behind Focus Mode:  { type: 'same' | 'default' | 'photo' | 'custom', url, photoId, thumb }
 *
 * `same` (how it starts) follows the widgets, so one choice changes both. The
 * photo itself is stored, not only its id: an id has to be looked up in a list
 * that another tab, another profile or a new download may have changed.
 *
 * Pure: no React, no network.
 */
import bgImage from '../assets/img/bg.webp';

const isLink = (bg) => (bg?.type === 'photo' || bg?.type === 'custom') && !!bg.url;

/** The picture of a background setting, or null for plain and motion. */
const imageOf = (bg) => {
  if (bg?.type === 'default') return { kind: 'image', url: bgImage, bundled: true };
  if (isLink(bg)) return { kind: 'image', url: bg.url, ...(bg.thumb ? { thumb: bg.thumb } : {}) };
  return null;
};

const PLAIN = Object.freeze({ kind: 'solid' });

/**
 * @param {{ canvasBg?: Object, focusBg?: Object, cardStyle?: string }} settings
 * @param {'canvas' | 'focus'} view
 * @returns {{ kind: 'solid' | 'orb' | 'image', url?: string, thumb?: string, bundled?: boolean }}
 */
export function sceneFor({ canvasBg, focusBg, cardStyle }, view) {
  if (cardStyle === 'solid') return PLAIN;
  if (view !== 'focus') {
    return imageOf(canvasBg) ?? { kind: canvasBg?.type === 'orb' ? 'orb' : 'solid' };
  }
  // Focus Mode is a picture: plain and motion have nothing to show there. Retro
  // does: its own dark ground, unless a photo was chosen for either view.
  const picture = (focusBg && focusBg.type !== 'same' ? imageOf(focusBg) : null) ?? imageOf(canvasBg);
  return picture ?? (cardStyle === 'retro' ? PLAIN : imageOf({ type: 'default' }));
}

/** Two scenes that look the same have the same key. */
export const sceneKey = (scene) => (scene.kind === 'image' ? scene.url : scene.kind);

/** What to store when `photo` from the list is chosen. */
export const photoBg = (photo) => ({
  type: 'photo',
  url: photo.regular || photo.url || null,
  photoId: photo.id,
  thumb: photo.thumb || photo.small || null,
});

/**
 * The same setting with another kind of background. What was picked before comes
 * back. Null when there is nothing to show yet, as no photo or link was given:
 * then the present background stays until one is.
 */
export function withType(bg, type) {
  if (type === 'photo') return bg?.photoId ? { ...bg, type } : null;
  if (type === 'custom') return bg?.url && !bg.photoId ? { ...bg, type } : null;
  return { ...bg, type };
}

/**
 * A background of its own for Focus Mode. It takes up what it had before, or
 * else starts as a copy of the one behind the widgets.
 *
 * @param {{ canvasBg?: Object, focusBg?: Object }} settings
 * @param {'photo' | 'custom'} [type] whichever it had, when left out
 */
export function ownFocusBg({ canvasBg, focusBg }, type) {
  const own = focusBg?.url || focusBg?.photoId ? focusBg : null;
  const from = own ?? (isLink(canvasBg) ? canvasBg : null);
  if (type === 'custom') return withType(from, type);
  if (from && !from.photoId && !type) return withType(from, 'custom');
  return withType(from, 'photo') ?? { type: 'default', url: null };
}

const read = (key) => {
  try {
    return localStorage.getItem(key) || null;
  } catch {
    return null;
  }
};

/**
 * Up to 5.3 Focus Mode kept its background in keys of its own and looked the
 * photo up by id. `state` is the stored settings.
 */
export function focusBgFromOldKeys(state) {
  if (state?.focusBg) return state.focusBg;
  const source = read('fm_bg_source');
  let own = { url: null };
  if (source === 'custom' && read('fm_custom_bg_url')) {
    own = { type: 'custom', url: read('fm_custom_bg_url') };
  } else if (source === 'curated') {
    let list = [];
    try {
      list = JSON.parse(read('fm_photos_cache') || '[]');
    } catch { /* an unreadable list is an empty one */ }
    const id = read('fm_selected_photo_id') ?? read('fm_current_photo_id') ?? list[0]?.id;
    const photo = list.find((p) => p.id === id);
    if (photo) own = photoBg(photo);
    // The list does not have it: the Wallpaper component looks it up.
    else if (id) own = { type: 'photo', url: null, photoId: id };
  }
  // The old switch was off for everyone, also for people who never chose a photo
  // there. Only a photo or a link of its own says that the two should differ.
  return state?.focusBgSync || !own.type ? { ...own, type: 'same' } : own;
}
