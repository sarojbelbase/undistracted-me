/** Two News widgets with different sources must not ask for each other's feeds. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';

const feed = (name) => [{ label: name, url: `https://${name}.test/rss` }];
const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });

/** A new tab: fresh modules, so only what was saved is left. */
async function newTab() {
  cleanup();
  await sleep(150); // the hub saves after 100 ms
  vi.resetModules();
  const fetch = vi.fn(async (url) => {
    const name = decodeURIComponent(String(url)).match(/\/\/(\w+)\.test/)[1];
    await sleep(name === 'a' ? 10 : 30);
    return new Response(JSON.stringify({ items: [{ title: `from ${name}`, link: `https://${name}.test/1`, isoDate: new Date().toISOString() }] }), { status: 200 });
  });
  vi.stubGlobal('fetch', fetch);
  const hub = await import('../../../app/data/dataHub');
  const { useRssMulti } = await import('../../../app/widgets/rss/useRssMulti');
  const mount = (names) => names.map((name) => {
    const feeds = feed(name);
    return renderHook(() => useRssMulti(feeds)).result;
  });
  return { hub, fetch, mount };
}
const titles = (widget) => widget.current.items.map((item) => item.title);

beforeEach(() => localStorage.clear());
afterEach(async () => {
  cleanup();
  await sleep(150);
  vi.unstubAllGlobals();
});

describe('two News widgets', () => {
  it('asks once for each and both show their own headlines', async () => {
    const tab = await newTab();
    const [a, b] = tab.mount(['a', 'b']);
    await sleep(500);
    expect(tab.fetch).toHaveBeenCalledTimes(2);
    expect(titles(a)).toEqual(['from a']);
    expect(titles(b)).toEqual(['from b']);
  });

  it('shows both saved lists in the next tab without asking', async () => {
    (await newTab()).mount(['a', 'b']);
    await sleep(300);
    const tab = await newTab();
    const [a, b] = tab.mount(['a', 'b']);
    await sleep(300);
    expect(tab.fetch).not.toHaveBeenCalled();
    expect(titles(a)).toEqual(['from a']);
    expect(titles(b)).toEqual(['from b']);
  });

  it('keeps a list the worker wrote over', async () => {
    const tab = await newTab();
    const [, b] = tab.mount(['a', 'b']);
    await sleep(300);
    await tab.hub.writeEntry('rss', [{ title: 'worker', link: 'x' }], { feedsKey: feed('a')[0].url });
    await sleep(300);
    expect(tab.fetch).toHaveBeenCalledTimes(2);
    expect(titles(b)).toEqual(['from b']);
  });

  it('does not loop with more widgets than the hub keeps lists for', async () => {
    const tab = await newTab();
    tab.mount(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    await sleep(600);
    expect(tab.fetch).toHaveBeenCalledTimes(7);
  });
});
