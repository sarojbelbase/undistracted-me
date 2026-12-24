// One place decides which background each mode shows, also for a choice that was
// made years ago in the old keys.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { focusBgFromOldKeys, ownFocusBg, photoBg, sceneFor, sceneKey, withType } from '../../../app/utilities/wallpaper';

const PHOTO = { type: 'photo', url: 'https://x.test/1.jpg', photoId: '1', thumb: 'https://x.test/1.webp' };
const OTHER = { type: 'photo', url: 'https://x.test/2.jpg', photoId: '2', thumb: null };
const LINK = { type: 'custom', url: 'https://x.test/mine.png' };
const SAME = { type: 'same', url: null };
const list = [1, 2, 3].map((n) => ({ id: String(n), regular: `https://x.test/${n}.jpg`, thumb: `https://x.test/${n}.webp` }));

beforeEach(() => localStorage.clear());

describe('sceneFor', () => {
  it.each([
    ['a photo', PHOTO], ['a link', LINK], ['a photo from before thumbs were kept', { type: 'photo', url: PHOTO.url, photoId: '1', color: null }],
  ])('shows %s in both modes while they are the same', (_, canvasBg) => {
    const settings = { canvasBg, focusBg: SAME };
    expect(sceneFor(settings, 'focus')).toEqual(sceneFor(settings, 'canvas'));
    expect(sceneFor(settings, 'focus').url).toBe(canvasBg.url);
  });

  it('shows the photo Focus Mode has for itself there only', () => {
    const settings = { canvasBg: PHOTO, focusBg: OTHER };
    expect(sceneFor(settings, 'canvas').url).toBe(PHOTO.url);
    expect(sceneFor(settings, 'focus').url).toBe(OTHER.url);
  });

  it.each(['solid', 'orb'])('is always a picture in Focus Mode, also while the widgets have %s', (type) => {
    const settings = { canvasBg: { type, url: PHOTO.url, photoId: '1' }, focusBg: SAME };
    expect(sceneFor(settings, 'canvas')).toEqual({ kind: type });
    expect(sceneFor(settings, 'focus')).toMatchObject({ kind: 'image', bundled: true });
  });

  it('falls back to something it can show', () => {
    expect(sceneFor({}, 'canvas')).toEqual({ kind: 'solid' });
    expect(sceneFor({ canvasBg: { type: 'photo', url: null } }, 'canvas')).toEqual({ kind: 'solid' });
    // An own photo that still has to be looked up: the one of the widgets meanwhile.
    expect(sceneFor({ canvasBg: PHOTO, focusBg: { type: 'photo', url: null, photoId: '9' } }, 'focus').url).toBe(PHOTO.url);
  });

  it('has one key for what looks the same', () => {
    expect(sceneKey(sceneFor({ canvasBg: PHOTO }, 'canvas'))).toBe(PHOTO.url);
    expect(sceneKey({ kind: 'orb' })).toBe('orb');
  });
});

describe('changing the kind', () => {
  it('brings back what was picked before', () => {
    expect(withType({ ...PHOTO, type: 'solid' }, 'photo')).toEqual(PHOTO);
    expect(withType({ ...LINK, type: 'orb' }, 'custom')).toEqual(LINK);
    expect(withType(PHOTO, 'solid')).toEqual({ ...PHOTO, type: 'solid' });
  });

  it('changes nothing until there is a photo or a link to show', () => {
    expect(withType({ type: 'solid', url: null }, 'photo')).toBeNull();
    expect(withType({ type: 'solid', url: null }, 'custom')).toBeNull();
    expect(withType({ ...LINK, type: 'solid' }, 'photo')).toBeNull(); // a link is no photo
    expect(withType(PHOTO, 'custom')).toBeNull();
  });

  it('gives Focus Mode its own, starting from what it shows', () => {
    expect(ownFocusBg({ canvasBg: PHOTO, focusBg: SAME })).toEqual(PHOTO);
    expect(ownFocusBg({ canvasBg: LINK, focusBg: SAME })).toEqual(LINK);
    expect(ownFocusBg({ canvasBg: { type: 'solid', url: null }, focusBg: SAME })).toEqual({ type: 'default', url: null });
    expect(ownFocusBg({ canvasBg: PHOTO, focusBg: { ...OTHER, type: 'same' } })).toEqual(OTHER);
    expect(ownFocusBg({ canvasBg: PHOTO, focusBg: SAME }, 'custom')).toBeNull();
    expect(ownFocusBg({ canvasBg: LINK, focusBg: SAME }, 'photo')).toEqual({ type: 'default', url: null });
  });

  it('stores the photo itself, not only its id', () => {
    expect(photoBg(list[0])).toEqual(PHOTO);
  });
});

describe('a choice from before', () => {
  const old = (keys) => Object.entries(keys).forEach(([k, v]) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)));

  it('is the photo that was picked, not the one the list had moved on to', () => {
    old({ fm_bg_source: 'curated', fm_selected_photo_id: '2', fm_current_photo_id: '3', fm_photos_cache: list });
    expect(focusBgFromOldKeys({ focusBgSync: false })).toEqual({ type: 'photo', url: list[1].regular, photoId: '2', thumb: list[1].thumb });
  });

  it('keeps an id the saved list does not have, so that it can be looked up', () => {
    old({ fm_bg_source: 'curated', fm_selected_photo_id: '25', fm_photos_cache: list });
    expect(focusBgFromOldKeys({})).toEqual({ type: 'photo', url: null, photoId: '25' });
  });

  it('keeps a link', () => {
    old({ fm_bg_source: 'custom', fm_custom_bg_url: LINK.url });
    expect(focusBgFromOldKeys({})).toEqual(LINK);
  });

  it('follows the widgets for everyone who never chose a photo in Focus Mode', () => {
    expect(focusBgFromOldKeys(null)).toEqual(SAME);
    expect(focusBgFromOldKeys({ focusBgSync: false })).toEqual(SAME);
    old({ fm_bg_source: 'default' });
    expect(focusBgFromOldKeys({ focusBgSync: false })).toEqual(SAME);
  });

  it('follows the widgets when that was switched on, and remembers the photo', () => {
    old({ fm_bg_source: 'curated', fm_selected_photo_id: '1', fm_photos_cache: list });
    expect(focusBgFromOldKeys({ focusBgSync: true })).toEqual({ ...PHOTO, type: 'same' });
  });

  it('reaches the settings store once, and a later choice wins over it', async () => {
    old({
      fm_bg_source: 'curated', fm_selected_photo_id: '1', fm_photos_cache: list,
      undistracted_settings: { state: { mode: 'dark', focusBgSync: false, canvasBg: LINK }, version: 5 },
    });
    vi.resetModules();
    const first = (await import('../../../app/store/useSettingsStore')).useSettingsStore;
    expect(first.getState()).toMatchObject({ focusBg: PHOTO, canvasBg: LINK });
    first.getState().setFocusBg(SAME);
    vi.resetModules();
    const next = (await import('../../../app/store/useSettingsStore')).useSettingsStore;
    expect(next.getState().focusBg).toEqual(SAME);
  });
});
