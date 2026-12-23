/**
 * Manual block rules as the service worker keeps them: the timers that lift a
 * timed block and blocks made without a page (right-click menu, AI tool).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

const NOW = new Date(2026, 11, 21, 10, 0, 0).getTime();

const timed = (domain, minutes) => ({
  domain,
  infinite: false,
  blockedUntil: NOW + minutes * 60_000,
  totalDurationMs: minutes * 60_000,
});

/** The rule the page adds for a manual block. */
const rule = (domain, id) => ({
  id,
  priority: 1,
  action: { type: 'redirect', redirect: { url: `chrome-extension://test-ext/entries/blocked.html?d=${domain}` } },
  condition: { urlFilter: `||${domain}/`, resourceTypes: ['main_frame'] },
});

const filters = (mock) => mock.rules().map((r) => r.condition.urlFilter).sort();
const timers = (mock) => [...mock.alarms.keys()].filter((n) => n.startsWith('UM_UNBLOCK_')).sort();
const dueAt = (mock) => mock.alarms.get(timers(mock)[0]).scheduledTime;

const setList = async (mock, list) => {
  await mock.chrome.storage.local.set({ blocked_sites: list });
  await settle();
};

/** A worker whose list and rules are as the page left them. */
async function start(list, { rules = true } = {}) {
  const mock = createChromeMock({ local: { blocked_sites: list } });
  if (rules) {
    await mock.chrome.declarativeNetRequest.updateDynamicRules({
      addRules: list.map((s, i) => rule(s.domain, 1000 + i)),
    });
  }
  return loadWorker(mock);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('unblock timers', () => {
  it('moves the timer when a site is blocked again for longer', async () => {
    const mock = await start([timed('youtube.com', 5)]);
    expect(dueAt(mock)).toBe(NOW + 5 * 60_000);

    await setList(mock, [timed('youtube.com', 120)]);

    expect(timers(mock)).toHaveLength(1);
    expect(dueAt(mock)).toBe(NOW + 120 * 60_000);
  });

  it('drops the timer of a block that turns into forever or goes away', async () => {
    const mock = await start([timed('youtube.com', 5), timed('reddit.com', 5)]);
    expect(timers(mock)).toHaveLength(2);

    await setList(mock, [{ domain: 'youtube.com', infinite: true, blockedUntil: null }]);

    expect(timers(mock)).toEqual([]);
    expect(filters(mock)).toEqual(['||youtube.com/']);
  });

  it('lifts exactly the block that ran out, whatever the domain looks like', async () => {
    const mock = await start([timed('my_site.example', 5), timed('youtube.com', 60)]);
    const [name] = timers(mock).filter((n) => !n.includes('youtube'));

    vi.setSystemTime(NOW + 6 * 60_000);
    mock.fireAlarm(name);
    await settle();

    expect(filters(mock)).toEqual(['||youtube.com/']);
  });

  it('keeps a site blocked when an old timer goes off after a longer re-block', async () => {
    const mock = await start([]);
    await mock.chrome.declarativeNetRequest.updateDynamicRules({ addRules: [rule('youtube.com', 1000)] });
    await setList(mock, [timed('youtube.com', 5)]);
    const [name] = timers(mock);
    expect(name).toBeDefined();
    await setList(mock, [timed('youtube.com', 120)]);

    vi.setSystemTime(NOW + 5 * 60_000);
    mock.fireAlarm(name);
    await settle();

    expect(filters(mock)).toEqual(['||youtube.com/']);
    expect(timers(mock)).toHaveLength(1);
  });

  it('lifts a block that ran out while the browser was closed', async () => {
    const mock = createChromeMock({ local: { blocked_sites: [timed('youtube.com', -5)] } });
    await mock.chrome.declarativeNetRequest.updateDynamicRules({ addRules: [rule('youtube.com', 1000)] });

    await loadWorker(mock);

    expect(filters(mock)).toEqual([]);
  });

  it('leaves the rules alone when there is no saved list', async () => {
    const mock = createChromeMock();
    await mock.chrome.declarativeNetRequest.updateDynamicRules({ addRules: [rule('youtube.com', 1000)] });

    await loadWorker(mock);

    expect(filters(mock)).toEqual(['||youtube.com/']);
  });

  it('keeps a site with both a daily limit and a running block blocked', async () => {
    const mock = await start([{ ...timed('youtube.com', 30), dailyLimitMinutes: 20, dailyAnchor: NOW }], { rules: false });

    expect(filters(mock)).toEqual(['||youtube.com/']);
    expect(timers(mock)).toHaveLength(1);
  });
});

describe('blocks made without a page', () => {
  it('blocking from the right-click menu keeps the other blocks', async () => {
    const mock = await start([{ domain: 'reddit.com', infinite: true, blockedUntil: null }]);
    vi.stubGlobal('localStorage', undefined); // the Chrome worker has none

    const tab = { id: 1, url: 'https://news.example/' };
    mock.chrome.contextMenus.onClicked.dispatch({ menuItemId: 'um-block-hour', pageUrl: tab.url }, tab);
    await settle(30);

    expect(mock.local.blocked_sites.map((s) => s.domain)).toEqual(['news.example', 'reddit.com']);
    expect(filters(mock)).toEqual(['||news.example/', '||reddit.com/']);
    // Open pages hold their own copy of the list and have to hear about it.
    expect(mock.sent).toContainEqual(
      expect.objectContaining({ type: 'UM_MCP_BLOCK_SITE', domain: 'news.example', minutes: 60 }),
    );
  });

  it('an AI block never shortens a running one', async () => {
    const reddit = { domain: 'reddit.com', infinite: true, blockedUntil: null, totalDurationMs: null };
    const mock = createChromeMock({ local: { blocked_sites: [reddit] } });
    vi.stubGlobal('chrome', mock.chrome);
    const { blockSite } = await import('../../../app/mcp/handlers/blocking.js');

    await blockSite({ site: 'reddit.com', minutes: 1 });

    expect(mock.local.blocked_sites).toEqual([reddit]);
  });

  it('an AI block keeps daily limits, including the one on the same site', async () => {
    const twitter = { domain: 'twitter.com', dailyLimitMinutes: 30, dailyAnchor: 1 };
    const youtube = { domain: 'youtube.com', dailyLimitMinutes: 20, dailyAnchor: 2 };
    const mock = createChromeMock({ local: { blocked_sites: [twitter, youtube] } });
    vi.stubGlobal('chrome', mock.chrome);
    const { blockSite } = await import('../../../app/mcp/handlers/blocking.js');

    await blockSite({ site: 'youtube.com', minutes: 15 });

    expect(mock.local.blocked_sites).toEqual([
      twitter,
      { ...youtube, infinite: false, blockedUntil: NOW + 15 * 60_000, totalDurationMs: 15 * 60_000 },
    ]);
    expect(filters(mock)).toEqual(['||youtube.com/']);
  });
});
