import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadCuratedPhotos, findPhoto, getPhotoLibrary, getThumbUrl } from '../../../app/utilities/photos';

const CACHE_KEY = 'fm_photos_cache';
const photo = (n) => ({ id: `p${n}`, regular: `https://example.com/${n}.jpg`, thumb: `https://example.com/${n}.webp`, color: '#18191b', query: 'x' });
const saved = () => JSON.parse(localStorage.getItem(CACHE_KEY));
const answer = (body, ok = true) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok, json: async () => body })));

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('the list of photos', () => {
  it('keeps the whole list, in its order, and only what is used of each photo', async () => {
    const list = Array.from({ length: 26 }, (_, i) => photo(i));
    answer(list);
    const got = await downloadCuratedPhotos();
    expect(got.map((p) => p.id)).toEqual(list.map((p) => p.id));
    expect(got[0]).toEqual({ id: 'p0', regular: photo(0).regular, thumb: photo(0).thumb });
    expect(saved()).toEqual(got);
    expect(getPhotoLibrary()).toEqual(got);
  });

  it.each([
    ['the server says no', () => answer({}, false)],
    ['the list is empty', () => answer([])],
    ['there is no connection', () => vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }))],
  ])('keeps the saved one when %s', async (_, arrange) => {
    localStorage.setItem(CACHE_KEY, JSON.stringify([photo(1)]));
    arrange();
    expect(await downloadCuratedPhotos()).toBeNull();
    expect(getPhotoLibrary()).toEqual([photo(1)]);
  });

  it('reads damaged storage as an empty list', () => {
    localStorage.setItem(CACHE_KEY, '{nope');
    expect(getPhotoLibrary()).toEqual([]);
    localStorage.setItem(CACHE_KEY, '{"a":1}');
    expect(getPhotoLibrary()).toEqual([]);
  });

  it('finds a photo in the saved list, and only else on the server', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify([photo(1)]));
    answer([photo(1), photo(2)]);
    expect((await findPhoto('p1')).id).toBe('p1');
    expect(fetch).not.toHaveBeenCalled();
    expect((await findPhoto('p2')).id).toBe('p2');
    expect(await findPhoto('p9')).toBeNull();
  });

  it('prefers the small version for a tile', () => {
    expect(getThumbUrl(photo(1))).toBe(photo(1).thumb);
    expect(getThumbUrl({ regular: 'r' })).toBe('r');
    expect(getThumbUrl(null)).toBeNull();
  });
});
