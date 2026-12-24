import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  hasHistoryAccess, requestHistoryAccess, dropHistoryAccess, searchBrowserHistory,
} from '../../../app/utilities/browserHistory.js';

afterEach(() => { delete globalThis.chrome; });

describe('browser history in search', () => {
  it('answers nothing where there is no extension API', async () => {
    expect(await hasHistoryAccess()).toBe(false);
    expect(await requestHistoryAccess()).toBe(false);
    expect(await searchBrowserHistory('git')).toEqual([]);
  });

  it('asks for and gives back only the history permission', async () => {
    const request = vi.fn(async () => true);
    const remove = vi.fn(async () => true);
    globalThis.chrome = { permissions: { request, remove, contains: async () => true } };
    expect(await requestHistoryAccess()).toBe(true);
    expect(request).toHaveBeenCalledWith({ permissions: ['history'] });
    await dropHistoryAccess();
    expect(remove).toHaveBeenCalledWith({ permissions: ['history'] });
    expect(await hasHistoryAccess()).toBe(true);
  });

  it('returns web pages only, once each, most visited first', async () => {
    const search = vi.fn(async () => [
      { url: 'https://a.com/x', title: 'A', visitCount: 2 },
      { url: 'chrome://settings', title: 'Settings', visitCount: 50 },
      { url: 'https://b.com/', title: '', visitCount: 9 },
      { url: 'https://a.com/x', title: 'A again', visitCount: 1 },
    ]);
    globalThis.chrome = { history: { search } };
    expect(await searchBrowserHistory(' a ', 4)).toEqual([
      { url: 'https://b.com/', title: 'https://b.com/' },
      { url: 'https://a.com/x', title: 'A' },
    ]);
    expect(search.mock.calls[0][0].text).toBe('a');
  });
});
