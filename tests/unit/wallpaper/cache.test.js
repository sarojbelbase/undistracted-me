// The copy the service worker saves when a tab closes before the page could.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveRaw } from '../../../app/utilities/wallpaperCache';

const URL_A = 'https://media.undistracted.me/backgrounds/1.jpg';
let put;
let hit;

beforeEach(() => {
  put = vi.fn(async () => {});
  hit = undefined;
  vi.stubGlobal('caches', { open: async () => ({ match: async () => hit, put }) });
});
afterEach(() => vi.unstubAllGlobals());

const answer = (status, type = 'image/jpeg') => vi.fn(async () => new Response('x', { status, headers: { 'content-type': type } }));

describe('saveRaw', () => {
  it('downloads the photo and saves it as raw', async () => {
    vi.stubGlobal('fetch', answer(200));
    await saveRaw(URL_A);
    expect(put.mock.calls[0][0]).toBe(URL_A);
    expect(put.mock.calls[0][1].headers.get('x-um-raw')).toBe('1');
  });

  it('leaves a saved copy alone', async () => {
    hit = new Response('x');
    vi.stubGlobal('fetch', answer(200));
    await saveRaw(URL_A);
    expect(fetch).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it.each([['an error', 404, 'image/jpeg'], ['a web page', 200, 'text/html'], ['an answer of no known type', 200, '']])('saves nothing for %s', async (_, status, type) => {
    vi.stubGlobal('fetch', answer(status, type));
    await saveRaw(URL_A);
    expect(put).not.toHaveBeenCalled();
  });

  it('only takes web addresses', async () => {
    vi.stubGlobal('fetch', answer(200));
    await saveRaw('chrome-extension://abc/x.jpg');
    expect(fetch).not.toHaveBeenCalled();
  });
});
