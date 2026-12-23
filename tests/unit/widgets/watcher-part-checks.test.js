/**
 * Watches on part of a page need DOMParser, which Chrome's worker lacks: an
 * open tab checks them.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { checkPartWatches } from '../../../app/utilities/watcherPage';

afterEach(() => vi.unstubAllGlobals());

const watch = (over) => ({
  id: 'w', url: 'https://shop.example/', title: 'Shop', enabled: true, interval: 60,
  selector: '', signature: null, value: null, status: 'idle', error: null, ...over,
});

function setup(items) {
  const data = { 'watcher:items': structuredClone(items) };
  const sendMessage = vi.fn(() => Promise.resolve());
  vi.stubGlobal('chrome', {
    runtime: { id: 'test-ext', sendMessage },
    storage: {
      local: {
        get: async (key) => ({ [key]: structuredClone(data[key]) }),
        set: async (values) => { Object.assign(data, structuredClone(values)); },
      },
    },
  });
  let price = '$10.00';
  const fetch = vi.fn(async () => ({ ok: true, text: async () => `<main><b class="price">${price}</b></main>` }));
  vi.stubGlobal('fetch', fetch);
  return { data, fetch, sendMessage, setPrice: (next) => { price = next; } };
}

const rows = (data) => data['watcher:items'];

describe('checkPartWatches', () => {
  it('checks the watches on part of a page and leaves whole pages to the worker', async () => {
    const { data, fetch } = setup([watch({ id: 'part', selector: '.price' }), watch({ id: 'whole' })]);

    await checkPartWatches();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(rows(data)[0].value).toBe('$10.00');
    expect(rows(data)[1].lastCheckedAt).toBeUndefined();
  });

  it('checks one watch now and reports a change to the worker', async () => {
    const { data, sendMessage, setPrice } = setup([watch({ id: 'part', selector: '.price' })]);
    await checkPartWatches('part');
    setPrice('$8.00');

    await checkPartWatches('part');

    expect(rows(data)[0].status).toBe('changed');
    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'WATCHER_CHANGED' }));
  });

  it('fetches nothing when no watch is on part of a page', async () => {
    const { fetch } = setup([watch({ id: 'whole' })]);

    await checkPartWatches();

    expect(fetch).not.toHaveBeenCalled();
  });
});
