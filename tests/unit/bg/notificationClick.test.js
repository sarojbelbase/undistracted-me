/**
 * Clicking a reminder leads somewhere: the watched page, or the new tab it
 * belongs to.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

const NEW_TAB = 'chrome-extension://test-ext/entries/index.html';

afterEach(() => vi.unstubAllGlobals());

async function click(id, local = {}) {
  const mock = createChromeMock({ local });
  await loadWorker(mock);
  mock.chrome.notifications.onClicked.dispatch(id);
  await settle(30);
  return mock;
}

const opened = (mock) => mock.openedTabs.map((t) => t.url);

describe('clicking a notification', () => {
  it('opens the watched page', async () => {
    const watch = { id: 'w1', url: 'https://shop.example/a', enabled: false };
    const mock = await click('watcher_w1', { 'watcher:items': [watch] });

    expect(opened(mock)).toEqual(['https://shop.example/a']);
    expect(mock.chrome.notifications.clear).toHaveBeenCalledWith('watcher_w1');
  });

  it('never opens a watch address that is not a web page', async () => {
    const mock = await click('watcher_w1', { 'watcher:items': [{ id: 'w1', url: 'javascript:alert(1)' }] });

    expect(opened(mock)).toEqual([NEW_TAB]);
  });

  it.each(['event_e1_2026-12-21_10:02', 'occ_1', 'sub_1', 'lookaway_1', 'pomodoro_done', 'countdown_done_1', 'routine-r1-0'])(
    'opens the new tab page for %s',
    async (id) => {
      expect(opened(await click(id))).toEqual([NEW_TAB]);
    },
  );

  it('leaves the schedule-end prompt to do its own thing', async () => {
    expect(opened(await click('profile-schedule-end'))).toEqual([]);
  });
});
