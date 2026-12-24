import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let online;
let browserOnline;
const load = async () => {
  vi.resetModules();
  online = await import('../../../app/utilities/online');
};
const fail = () => Promise.reject(new TypeError('Failed to fetch'));
const get = (url, opts) => online.netFetch(url, undefined, opts).catch((err) => err);
const cut = async () => {
  globalThis.fetch.mockImplementation(fail);
  await get('https://a.test/1');
  await get('https://b.test/1');
  await get('https://a.test/2');
};

beforeEach(async () => {
  vi.useFakeTimers();
  browserOnline = true;
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => browserOnline);
  globalThis.fetch = vi.fn(async () => new Response('ok'));
  await load();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('online', () => {
  it('follows the browser and tells listeners once per change', () => {
    const seen = vi.fn();
    online.subscribeOnline(seen);
    globalThis.dispatchEvent(new Event('offline'));
    globalThis.dispatchEvent(new Event('offline'));
    expect(online.isOnline()).toBe(false);
    globalThis.dispatchEvent(new Event('online'));
    expect(online.isOnline()).toBe(true);
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it('lets nothing out while the browser is offline', async () => {
    browserOnline = false;
    globalThis.dispatchEvent(new Event('offline'));
    expect(online.isOfflineError(await get('https://a.test'))).toBe(true);
    vi.advanceTimersByTime(3_600_000);
    expect(online.isOfflineError(await get('https://a.test'))).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('calls it offline after three misses on two servers', async () => {
    await cut();
    expect(online.isOnline()).toBe(false);
    fetch.mockClear();
    expect(online.isOfflineError(await get('https://a.test/3'))).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not blame the internet for one server that is down', async () => {
    fetch.mockImplementation(fail);
    for (let i = 0; i < 6; i += 1) await get(`https://a.test/${i}`);
    expect(online.isOnline()).toBe(true);
  });

  it('starts over when any server answers, even with an error', async () => {
    fetch.mockImplementation(fail);
    await get('https://a.test');
    await get('https://b.test');
    fetch.mockResolvedValueOnce(new Response('', { status: 500 }));
    await get('https://c.test');
    fetch.mockImplementation(fail);
    await get('https://a.test');
    expect(online.isOnline()).toBe(true);
  });

  it('ignores canceled requests and addresses the user typed', async () => {
    fetch.mockImplementation(() => Promise.reject(new DOMException('stop', 'AbortError')));
    for (const h of ['a', 'b', 'c', 'd']) await get(`https://${h}.test`);
    fetch.mockImplementation(fail);
    for (const h of ['a', 'b', 'c', 'd']) await get(`https://${h}.test`, { anySite: true });
    expect(online.isOnline()).toBe(true);
  });

  it('lets one request test the connection after the wait, and waits longer each time', async () => {
    await cut();
    vi.advanceTimersByTime(30_000);
    fetch.mockClear();
    const both = await Promise.all([get('https://a.test'), get('https://b.test')]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(both.filter(online.isOfflineError)).toHaveLength(1);
    vi.advanceTimersByTime(30_000);
    expect(online.mayRequest()).toBe(false);
    vi.advanceTimersByTime(30_000);
    fetch.mockResolvedValue(new Response('ok'));
    await get('https://a.test');
    expect(online.isOnline()).toBe(true);
  });

  it('tryAgain asks once, at once', async () => {
    await cut();
    fetch.mockClear();
    expect(await online.tryAgain()).toBe(false);
    fetch.mockResolvedValue(new Response('ok'));
    expect(await online.tryAgain()).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('sends nothing by itself', async () => {
    await cut();
    fetch.mockClear();
    vi.advanceTimersByTime(86_400_000);
    expect(fetch).not.toHaveBeenCalled();
  });
});
