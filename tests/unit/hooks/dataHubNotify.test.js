/** A hub change reaches only what reads the part that changed. */
import { describe, it, expect, vi, afterEach } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

describe('dataHub change notices', () => {
  it('keeps unchanged entries and leaves their listeners alone', async () => {
    let onChanged;
    const hub = { rss: { data: [1], updatedAt: 1 }, stocks: { data: [2], updatedAt: 1 } };
    vi.stubGlobal('chrome', {
      storage: {
        local: { get: vi.fn(async () => ({ um_datahub: hub })), set: vi.fn() },
        onChanged: { addListener: (fn) => { onChanged = fn; } },
      },
    });
    vi.resetModules();
    const { subscribe, readEntry, getEntrySnapshot } = await import('../../../app/data/dataHub.js');
    await readEntry('rss');
    const rss = vi.fn();
    const stocks = vi.fn();
    subscribe(rss, 'rss');
    subscribe(stocks, 'stocks');
    const stocksEntry = getEntrySnapshot('stocks');

    const send = (value) => onChanged({ um_datahub: { newValue: value } }, 'local');
    send(structuredClone(hub));
    expect(rss).not.toHaveBeenCalled();
    expect(stocks).not.toHaveBeenCalled();

    send({ ...structuredClone(hub), rss: { data: [3], updatedAt: 2 } });
    expect(rss).toHaveBeenCalledTimes(1);
    expect(stocks).not.toHaveBeenCalled();
    expect(getEntrySnapshot('rss').data).toEqual([3]);
    expect(getEntrySnapshot('stocks')).toBe(stocksEntry);
  });
});
