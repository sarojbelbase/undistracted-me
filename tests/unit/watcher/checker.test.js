/**
 * A watched page raises one alert per change, not one per check until the
 * person opens it.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { runWatcherChecks, checkWatchNow } from '../../../app/utilities/watcher.js';
import { createChromeMock } from '../bg/chromeMock';

const NOW = new Date(2026, 11, 21, 10, 0, 0).getTime();
const page = (text) => `<html><head><title>Shop</title></head><body><p>${text}</p></body></html>`;
const watch = { id: 'w1', url: 'https://shop.example/a', enabled: true, interval: 5 };

let mock;
let body;

const later = () => vi.setSystemTime(Date.now() + 6 * 60_000);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  mock = createChromeMock({ local: { 'watcher:items': [watch] } });
  vi.stubGlobal('chrome', mock.chrome);
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => body })));
  body = page('sold out');
  await runWatcherChecks(); // the baseline
  later();
  body = page('in stock');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('watcher alerts', () => {
  it('reports a change once', async () => {
    expect((await runWatcherChecks()).changed.map((w) => w.id)).toEqual(['w1']);

    later();
    expect((await runWatcherChecks()).changed).toEqual([]);
    // The card still shows the change until the person opens it.
    expect(mock.local['watcher:items'][0]).toMatchObject({ status: 'changed', newChange: true });
  });

  it('"check now" does not repeat an alert either', async () => {
    expect((await checkWatchNow('w1')).changed.map((w) => w.id)).toEqual(['w1']);

    later();
    expect((await checkWatchNow('w1')).changed).toEqual([]);
  });

  it('leaves an element watch alone where the element cannot be read', async () => {
    // Chrome's worker has no DOMParser: the whole page would be compared instead.
    vi.stubGlobal('DOMParser', undefined);
    const element = { ...watch, id: 'w2', selector: '#price', signature: 'x', value: 'Rs 10', lastCheckedAt: null };
    await mock.chrome.storage.local.set({ 'watcher:items': [element] });
    fetch.mockClear();

    expect((await runWatcherChecks()).changed).toEqual([]);
    expect((await checkWatchNow('w2')).changed).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    expect(mock.local['watcher:items']).toEqual([element]);
  });

  it('reports the next change again', async () => {
    await runWatcherChecks();
    later();
    body = page('sold out again');

    expect((await runWatcherChecks()).changed.map((w) => w.id)).toEqual(['w1']);
  });
});
