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

const HOSTED = 'https://media.undistracted.me/backgrounds';
const gif = (status = 200) => new Response(status === 200 ? new Uint8Array(4) : null, { status, headers: { 'content-type': 'image/gif' } });

describe('a download that fails', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each([
    ['is told to slow down', () => gif(429)],
    ['meets a server error', () => gif(503)],
    ['loses the connection', () => { throw new TypeError('Failed to fetch'); }],
  ])('tries twice more by itself when it %s', async (name, answer) => {
    const fetched = vi.fn(async () => (fetched.mock.calls.length < 3 ? answer() : gif()));
    vi.stubGlobal('fetch', fetched);
    const file = openWallpaper(`${HOSTED}/${name.length}.gif`);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetched).toHaveBeenCalledTimes(3);
    expect(await file.ready).toMatch(/^blob:/);
    file.close();
  });

  it.each([[503, 3], [404, 1]])('gives up after a %i, having asked %i time(s)', async (status, times) => {
    vi.stubGlobal('fetch', vi.fn(async () => gif(status)));
    const url = `${HOSTED}/${status}.gif`;
    const file = openWallpaper(url);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetch).toHaveBeenCalledTimes(times);
    expect(load(url)).toEqual({ phase: 'failed', offline: false });
    file.close();
  });

  it('asks no more once nobody is waiting', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => gif(503)));
    const file = openWallpaper(`${HOSTED}/left.gif`);
    await vi.advanceTimersByTimeAsync(10);
    file.close();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetch).toHaveBeenCalledOnce();
  });
});

describe('our own photos', () => {
  it('are saved even when once remembered as unreadable', async () => {
    const url = `${HOSTED}/flag.gif`;
    localStorage.setItem('um_photo_looks', JSON.stringify({ [url]: '' }));
    vi.stubGlobal('fetch', vi.fn(async () => gif()));
    const file = openWallpaper(url);
    expect(await file.ready).toMatch(/^blob:/);
    expect(fetch).toHaveBeenCalledOnce();
    file.close();
  });
});

describe('a tab closed in the middle of a download', () => {
  let sent;
  beforeEach(() => {
    sent = vi.fn(async () => {});
    vi.stubGlobal('chrome', { runtime: { id: 'me', sendMessage: sent } });
  });
  const leave = () => globalThis.dispatchEvent(new Event('pagehide'));

  it('hands the photo to the worker', async () => {
    serve();
    const url = `${HOSTED}/cut.gif`;
    const file = openWallpaper(url);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    leave();
    expect(sent).toHaveBeenCalledWith({ type: 'wallpaper-save', url });
    file.close();
  });

  it('says nothing on the website, where Chrome throws without an extension id', async () => {
    serve();
    sent = vi.fn(() => { throw new TypeError('No extension id'); });
    vi.stubGlobal('chrome', { runtime: { sendMessage: sent } });
    const file = openWallpaper(`${HOSTED}/site.gif`);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    leave();
    expect(sent).not.toHaveBeenCalled();
    file.close();
  });

  it('says nothing about a photo that is already saved', async () => {
    vi.stubGlobal('caches', { open: async () => ({ match: async () => undefined, put: async () => {}, keys: async () => [] }) });
    vi.stubGlobal('fetch', vi.fn(async () => gif()));
    const file = openWallpaper(`${HOSTED}/done.gif`);
    await file.ready;
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    leave();
    expect(sent).not.toHaveBeenCalled();
    file.close();
  });
});

describe('a copy the worker saved as it came', () => {
  it('is sized to the screen when read, and saved that way', async () => {
    const put = vi.fn(async () => {});
    const raw = new Response(new Uint8Array(8), { headers: { 'content-type': 'image/jpeg', 'x-um-raw': '1' } });
    vi.stubGlobal('caches', { open: async () => ({ match: async () => raw, put, keys: async () => [] }) });
    vi.stubGlobal('Image', class {
      naturalWidth = 6000;
      naturalHeight = 4000;
      set src(_) { queueMicrotask(() => this.onload()); }
      decode() { return Promise.resolve(); }
    });
    vi.stubGlobal('createImageBitmap', vi.fn(async (_, o) => ({ width: o.resizeWidth, height: o.resizeHeight, close() {} })));
    vi.stubGlobal('OffscreenCanvas', class {
      getContext() { return { drawImage() {} }; }
      convertToBlob({ type }) { return new Response('ok', { headers: { 'content-type': type } }).blob(); } // a Blob that Response takes
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.stubGlobal('fetch', vi.fn());
    const file = openWallpaper(`${HOSTED}/raw.jpg`);
    await file.ready;
    expect(fetch).not.toHaveBeenCalled();
    expect(createImageBitmap).toHaveBeenCalled();
    await vi.waitFor(() => expect(put).toHaveBeenCalled());
    expect(put.mock.calls[0][1].headers.get('x-um-raw')).toBeNull();
    file.close();
  });
});

describe('a saved copy that is no picture', () => {
  it.each([['as the page saved it', {}], ['as the worker saved it', { 'x-um-raw': '1' }]])('is deleted and downloaded again, %s', async (name, extra) => {
    const url = `${HOSTED}/bad-${name.length}.gif`;
    let hit = new Response('junk', { headers: { 'content-type': 'image/gif', ...extra } });
    const remove = vi.fn(async () => { hit = undefined; });
    vi.stubGlobal('caches', { open: async () => ({ match: async () => hit, delete: remove, put: async () => {}, keys: async () => [] }) });
    vi.stubGlobal('Image', class {
      naturalWidth = 64;
      naturalHeight = 40;
      set src(value) { queueMicrotask(() => (value === 'blob:bad' ? this.onerror() : this.onload())); }
      decode() { return Promise.resolve(); }
    });
    URL.createObjectURL = vi.fn().mockReturnValueOnce('blob:bad').mockReturnValue('blob:good');
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.stubGlobal('fetch', vi.fn(async () => gif()));
    const file = openWallpaper(url);
    expect(await file.ready).toBe('blob:good');
    expect(remove).toHaveBeenCalledWith(url);
    expect(fetch).toHaveBeenCalledOnce();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:bad');
    expect(load(url)).toBeUndefined();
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
