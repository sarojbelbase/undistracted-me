/** Without internet the worker sends nothing and what is saved stays. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

const story = (n) => ({ title: `Story ${n}`, link: `https://a.test/${n}`, isoDate: '2026-12-20T10:00:00Z', source: 'A' });
const hub = {
  um_datahub: {
    rss: { data: [story(1)], updatedAt: 1, feedsKey: 'https://a.test/rss|https://b.test/rss' },
    stocks: { data: [{ sym: 'NABIL', data: { prices: [1, 2], ltp: 2 } }], updatedAt: 1 },
  },
};
const start = async () => {
  const mock = createChromeMock({
    local: {
      ...structuredClone(hub),
      rss_feed_config: [{ url: 'https://a.test/rss', label: 'A' }, { url: 'https://b.test/rss', label: 'B' }],
      stocks_config: ['NABIL', 'NTC'],
    },
  });
  await loadWorker(mock);
  return mock;
};
const alarm = async (mock, name) => {
  mock.fireAlarm(name);
  await settle();
};
const saved = (mock) => mock.local.um_datahub;

afterEach(() => {
  globalThis.dispatchEvent(new Event('online'));
  vi.unstubAllGlobals();
});

describe('the worker without internet', () => {
  it('waits for the internet, then loads what it skipped', async () => {
    const mock = await start();
    const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ items: [story(2)] }) }));
    vi.stubGlobal('fetch', fetch);
    globalThis.dispatchEvent(new Event('offline'));
    await alarm(mock, 'UM_RSS');
    expect(fetch).not.toHaveBeenCalled();
    globalThis.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(saved(mock).rss.data[0].title).toBe('Story 2'));
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('keeps saved stories and prices when nothing answers', async () => {
    const mock = await start();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    await alarm(mock, 'UM_RSS');
    await alarm(mock, 'UM_STOCKS');
    expect(saved(mock).rss.data).toEqual([story(1)]);
    expect(saved(mock).stocks.updatedAt).toBe(1);
  });

  it('keeps the saved stories of the one feed that failed', async () => {
    const mock = await start();
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (String(url).includes('a.test')) throw new TypeError('Failed to fetch');
      return { ok: true, status: 200, json: async () => ({ items: [story(2)] }) };
    }));
    await alarm(mock, 'UM_RSS');
    await vi.waitFor(() => expect(saved(mock).rss.data).toHaveLength(2));
    expect(saved(mock).rss.data.map((s) => s.title).sort()).toEqual(['Story 1', 'Story 2']);
  });
});
