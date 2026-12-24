import { describe, expect, it, vi } from 'vitest';
import {
  backgroundUrls, browserName, formatSize, pictureBytes, readBackground, readDeviceMemory,
  readHeap, readMemory, readOpenTabs, readOurTabs, readSaved,
} from '../../../app/utilities/memory';
import { searchSettings } from '../../../app/components/settings/searchIndex';

const MB = 1024 * 1024;
const PAGE = '/entries/index.html';

describe('formatSize', () => {
  it('keeps one decimal below 10 MB and none from there', () => {
    expect(formatSize(0)).toBe('0 MB');
    expect(formatSize(2000)).toBe('< 0.1 MB');
    expect(formatSize(0.4 * MB)).toBe('0.4 MB');
    expect(formatSize(9.4 * MB)).toBe('9.4 MB');
    expect(formatSize(9.97 * MB)).toBe('10 MB');
    expect(formatSize(41.6 * MB)).toBe('42 MB');
    expect(formatSize(1536 * MB)).toBe('1.5 GB');
  });
});

describe('a browser without the API gets no line', () => {
  it('answers null for each', async () => {
    expect(readHeap({})).toBeNull();
    expect(await readOurTabs(undefined, PAGE)).toBeNull();
    expect(await readBackground({ runtime: {} })).toBeNull();
    expect(await readOpenTabs({})).toBeNull();
    expect(await readSaved({ api: undefined, local: undefined, storage: undefined })).toBeNull();
    expect(readDeviceMemory({})).toBeNull();
  });
});

describe('pictures', () => {
  it('counts the same picture once and adds every canvas', () => {
    const doc = document.implementation.createHTMLDocument('');
    doc.body.innerHTML = '<img src="a.png"><img src="a.png"><canvas width="10" height="10"></canvas>'
      + '<div style="background-image: url(b.png)"></div><div style="background-image: url(b.png)"></div>';
    for (const img of doc.images) {
      Object.defineProperties(img, { complete: { value: true }, naturalWidth: { value: 20 }, naturalHeight: { value: 10 } });
    }
    const view = { devicePixelRatio: 1, getComputedStyle: (el) => ({ backgroundImage: el.style.backgroundImage || 'none' }) };
    Object.defineProperty(doc, 'defaultView', { value: view });
    expect(pictureBytes(doc, () => 1000)).toBe(20 * 10 * 4 + 10 * 10 * 4 + 1000);
  });

  it('takes the one file of an image-set that this screen loads', () => {
    const value = 'image-set(url("a.webp") 1dppx, url("a-2x.webp") 2dppx), linear-gradient(red, blue), url("c.png")';
    expect(backgroundUrls(value, 2)).toEqual(['a-2x.webp', 'c.png']);
    expect(backgroundUrls(value, 1)).toEqual(['a.webp', 'c.png']);
    expect(backgroundUrls('none')).toEqual([]);
  });
});

describe('our tabs', () => {
  const view = (pathname) => ({ location: { pathname } });
  const context = (path) => ({ documentUrl: `chrome-extension://abc${path}` });

  it('counts new tabs only, and how many share this heap', async () => {
    const api = {
      extension: { getViews: () => [view(PAGE), view(PAGE), view('/entries/blocked.html')] },
      runtime: { getContexts: async () => [context(PAGE), context(PAGE), context(PAGE), context('/entries/blocked.html')] },
    };
    expect(await readOurTabs(api, PAGE)).toEqual({ open: 3, sharing: 2 });
  });

  it('works with only one of the two ways', async () => {
    expect(await readOurTabs({ extension: { getViews: () => [view(PAGE)] } }, PAGE)).toEqual({ open: 1, sharing: 1 });
  });

  it('says if the worker is awake without sending it anything', async () => {
    const sendMessage = vi.fn();
    const api = (list) => ({ runtime: { sendMessage, getContexts: async () => list } });
    expect(await readBackground(api([{}]))).toBe('awake');
    expect(await readBackground(api([]))).toBe('asleep');
    expect(sendMessage).not.toHaveBeenCalled();
  });
});

describe('sums', () => {
  it('counts tabs and their windows', async () => {
    const api = { tabs: { query: async () => [{ windowId: 1 }, { windowId: 1 }, { windowId: 2 }] } };
    expect(await readOpenTabs(api)).toEqual({ tabs: 3, windows: 2 });
  });

  it('adds extension storage, page storage and databases, not our own cached code', async () => {
    const saved = await readSaved({
      api: { storage: { local: { getBytesInUse: async () => 100 } } },
      local: { length: 1, key: () => 'ab', getItem: () => 'cdef' },
      storage: { estimate: async () => ({ usage: 500, usageDetails: { serviceWorkerRegistrations: 450 } }) },
    });
    expect(saved).toBe(100 + 6 + 50);
  });

  it('measures the stored values where the browser will not', async () => {
    const api = { storage: { local: { get: async () => ({ a: 'xy' }) } } };
    expect(await readSaved({ api, local: undefined, storage: undefined })).toBe(5);
  });

  it('totals the heap and the pictures', async () => {
    vi.stubGlobal('performance', { memory: { usedJSHeapSize: 5 * MB, totalJSHeapSize: 8 * MB } });
    const reading = await readMemory();
    expect(reading.total).toBe(5 * MB + reading.pictures);
    vi.unstubAllGlobals();
  });
});

describe('words for the computer and the browser', () => {
  it('says "or more" where a browser stops counting', () => {
    expect(readDeviceMemory({ deviceMemory: 8 })).toEqual({ gb: 8, orMore: true });
    expect(readDeviceMemory({ deviceMemory: 16 })).toEqual({ gb: 16, orMore: false });
    expect(readDeviceMemory({ deviceMemory: 4 })).toEqual({ gb: 4, orMore: false });
  });

  it('names the browser and its major version', () => {
    expect(browserName('Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36')).toBe('Chrome 140');
    expect(browserName('Mozilla/5.0 Gecko/20100101 Firefox/141.0')).toBe('Firefox 141');
    expect(browserName('Mozilla/5.0 Chrome/140.0 Safari/537.36 Edg/140.0')).toBe('Edge 140');
  });
});

describe('settings search', () => {
  it.each(['memory', 'ram', 'heap', 'tabs', 'storage', 'speed'])('finds the group by "%s"', (word) => {
    expect(searchSettings(word).map((e) => `${e.tab}:${e.id}`)).toContain('about:memory');
  });
});
