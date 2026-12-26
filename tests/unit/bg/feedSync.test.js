/**
 * Every new tab sends the worker its feed and symbol lists. That must not refetch
 * what is already cached and current.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

const NOW = new Date(2026, 11, 21, 10, 0, 0).getTime();
const feeds = [{ label: 'News', url: 'https://news.example/rss' }];
const symbols = ['NABIL'];

const cache = (ageMin) => ({
  rss: { data: [], feedsKey: feeds[0].url, updatedAt: NOW - ageMin * 60_000 },
  stocks: { data: [], symbolsKey: JSON.stringify(symbols), updatedAt: NOW - ageMin * 60_000 },
});

async function worker(ageMin) {
  const mock = createChromeMock({
    local: { rss_feed_config: feeds, stocks_config: symbols, um_datahub: cache(ageMin) },
  });
  await loadWorker(mock);
  fetch.mockClear();
  return mock;
}

const send = async (mock, message) => {
  await mock.message(message);
  await settle();
};

const fetched = () => fetch.mock.calls.map(([url]) => new URL(url).pathname.split('/').pop());

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('list sync from a new tab', () => {
  it('fetches nothing when the lists are the same and the cache is current', async () => {
    const mock = await worker(5);
    await send(mock, { type: 'RSS_CONFIG_SYNC', feeds });
    await send(mock, { type: 'STOCKS_CONFIG_SYNC', symbols });
    expect(fetched()).toEqual([]);
  });

  it('fetches again when the cache is old', async () => {
    const mock = await worker(45);
    await send(mock, { type: 'RSS_CONFIG_SYNC', feeds });
    await send(mock, { type: 'STOCKS_CONFIG_SYNC', symbols });
    expect(fetched()).toEqual(['feed', 'chart']);
  });

  it('fetches a changed list at once', async () => {
    const mock = await worker(5);
    await send(mock, { type: 'STOCKS_CONFIG_SYNC', symbols: ['NABIL', 'NICA'] });
    expect(fetched()).toEqual(['chart', 'chart']);
    expect(mock.local.stocks_config).toEqual(['NABIL', 'NICA']);
  });
});

describe('two News cards', () => {
  it('keeps the other card\'s stories when the worker loads one', async () => {
    const mine = [{ title: 'Kept', link: 'https://news.example/kept' }];
    const mock = createChromeMock({
      local: { um_datahub: { rss: { data: mine, feedsKey: feeds[0].url, updatedAt: NOW - 60_000 } } },
    });
    await loadWorker(mock);
    fetch.mockResolvedValue(new Response(JSON.stringify({ items: [{ title: 'Other', link: 'https://other.example/1' }] }), { status: 200 }));
    await send(mock, { type: 'RSS_CONFIG_SYNC', feeds: [{ label: 'Other', url: 'https://other.example/rss' }] });
    await new Promise((done) => { setTimeout(done, 150); }); // the store saves after 100 ms
    expect(mock.local.um_datahub.rss.feedsKey).toBe('https://other.example/rss');
    expect(mock.local.um_datahub.rss.others[feeds[0].url].data).toEqual(mine);
  });
});

describe('a feed that sends nothing', () => {
  it('is not saved, so the page asks by itself', async () => {
    const mock = await worker(45);
    fetch.mockResolvedValue(new Response(JSON.stringify({ items: [] }), { status: 200 }));
    await send(mock, { type: 'RSS_CONFIG_SYNC', feeds: [{ label: 'Other', url: 'https://other.example/rss' }] });
    await new Promise((done) => { setTimeout(done, 150); }); // the store saves after 100 ms
    expect(mock.local.um_datahub.rss.feedsKey).toBe(feeds[0].url);
  });
});
