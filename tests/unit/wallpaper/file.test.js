// Downloading a background: how far it is, one download for everyone who asks,
// and nothing left behind.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWallpaperStore } from '../../../app/store/useWallpaperStore';
import { openWallpaper, retryWallpaper } from '../../../app/utilities/wallpaperFile';

const load = (url) => useWallpaperStore.getState().loads[url];
let urls;
let signal;
let send;
let made = 0;

/** A server that sends a piece whenever the test says so. */
const serve = ({ length = 10, ok = true, type = 'image/gif' } = {}) => {
  vi.stubGlobal('fetch', vi.fn(async (_, init) => {
    signal = init.signal;
    const body = new ReadableStream({ start(c) { send = c; } });
    signal.addEventListener('abort', () => { try { send.error(new DOMException('', 'AbortError')); } catch { /* closed */ } });
    return new Response(ok ? body : null, { status: ok ? 200 : 404, headers: { 'content-type': type, ...(length ? { 'content-length': String(length) } : {}) } });
  }));
};
const piece = (n) => send.enqueue(new Uint8Array(n));

beforeEach(() => {
  urls = [];
  useWallpaperStore.setState({ loads: {}, shown: null });
  vi.stubGlobal('Image', class {
    naturalWidth = 0;
    naturalHeight = 0;
    set src(value) { queueMicrotask(() => (value.includes('broken') ? this.onerror() : this.onload())); }
    decode() { return Promise.resolve(); }
  });
  URL.createObjectURL = vi.fn(() => { urls.push(`blob:${++made}`); return urls.at(-1); });
  URL.revokeObjectURL = vi.fn((url) => { urls = urls.filter((u) => u !== url); });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); });

describe('openWallpaper', () => {
  it('tells the percent, then that it is applying, then nothing', async () => {
    serve();
    const said = [];
    const stop = useWallpaperStore.subscribe((s) => said.push(s.loads['https://x.test/a.gif'] ?? null));
    const file = openWallpaper('https://x.test/a.gif');
    await vi.waitFor(() => expect(send).toBeTruthy());
    piece(4);
    await vi.waitFor(() => expect(load('https://x.test/a.gif')).toMatchObject({ progress: 40 }));
    piece(6);
    send.close();
    expect(await file.ready).toMatch(/^blob:/);
    stop();
    expect(said.map((l) => l && `${l.phase} ${l.progress ?? '-'}`)).toEqual([
      'downloading -', 'downloading 40', 'downloading 100', 'applying -', 'applying -', null,
    ]);
    file.close();
    expect(urls).toEqual([]);
  });

  it('does not invent a percent when the size is not told', async () => {
    serve({ length: 0 });
    const file = openWallpaper('https://x.test/b.gif');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await vi.waitFor(() => expect(load('https://x.test/b.gif')).toBeTruthy());
    piece(4);
    await Promise.resolve();
    expect(load('https://x.test/b.gif')).toEqual({ phase: 'downloading', progress: null });
    file.close();
  });

  it('shares one download, and stops it when the last one leaves', async () => {
    serve();
    const one = openWallpaper('https://x.test/c.gif');
    const two = openWallpaper('https://x.test/c.gif');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    one.close();
    one.close(); // closing twice counts once
    expect(signal.aborted).toBe(false);
    two.close();
    expect(signal.aborted).toBe(true);
    expect(load('https://x.test/c.gif')).toBeUndefined();
    expect(urls).toEqual([]);
  });

  it.each([
    ['is not there', { ok: false }],
    ['is a web page', { type: 'text/html' }],
  ])('says so when the photo %s, and can try again', async (_, answer) => {
    serve(answer);
    const url = `https://x.test/${answer.type ?? 'gone'}.gif`;
    const file = openWallpaper(url);
    await vi.waitFor(() => expect(load(url)).toEqual({ phase: 'failed', offline: false }));
    serve();
    retryWallpaper(url);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await vi.waitFor(() => expect(load(url)?.phase).toBe('downloading'));
    piece(10);
    send.close();
    expect(await file.ready).toMatch(/^blob:/);
    expect(load(url)).toBeUndefined();
    file.close();
  });

  it('waits for the internet and then goes on by itself', async () => {
    serve();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    globalThis.dispatchEvent(new Event('offline'));
    const url = 'https://x.test/d.gif';
    const file = openWallpaper(url);
    await vi.waitFor(() => expect(load(url)).toEqual({ phase: 'failed', offline: true }));
    expect(fetch).not.toHaveBeenCalled();
    online.mockReturnValue(true);
    globalThis.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(load(url)?.phase).toBe('downloading'));
    file.close();
  });

  it('shows our own files without a word', async () => {
    const file = openWallpaper('/assets/bg.webp');
    expect(await file.ready).toBe('/assets/bg.webp');
    expect(useWallpaperStore.getState().loads).toEqual({});
    file.close();
  });
});

describe('a site that does not let its pictures be read', () => {
  it('is asked once, and its picture shows by address', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    vi.stubGlobal('Image', class {
      naturalWidth = 64;
      naturalHeight = 40;
      set src(value) { queueMicrotask(() => this.onload()); }
      decode() { return Promise.resolve(); }
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => { throw new DOMException('', 'SecurityError'); });
    const url = 'https://closed.test/a.jpg';
    for (let i = 0; i < 2; i++) {
      const file = openWallpaper(url);
      expect(await file.ready).toBe(url);
      file.close();
    }
    expect(fetch).toHaveBeenCalledOnce();
    expect(load(url)).toBeUndefined();
  });
});
