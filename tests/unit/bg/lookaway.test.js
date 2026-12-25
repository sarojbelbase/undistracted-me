/** When a due break still needs a system notification. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

const NOW = new Date(2026, 11, 21, 10, 0, 0);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

async function fireOn(url, local = {}) {
  const mock = createChromeMock({ local, tabs: [{ id: 1, url, active: true }], alarms: [{ name: 'UM_LOOKAWAY', periodInMinutes: 20 }] });
  await loadWorker(mock);
  await settle();
  mock.fireAlarm('UM_LOOKAWAY');
  await settle();
  return mock.notifications.filter((n) => n.id.startsWith('lookaway_'));
}

describe('a due break', () => {
  it.each([
    ['the notch on', { notch_settings: { enabled: true } }],
    ['the notch off', { notch_settings: { enabled: false } }],
    ['the notch hidden here', { notch_hidden_hosts: ['example.com'] }],
  ])('needs no notification on a website with %s: the screen shows there', async (_name, local) => {
    expect(await fireOn('https://example.com/a', local)).toHaveLength(0);
  });

  it.each([
    'chrome://settings/',
    'https://chromewebstore.google.com/detail/x',
    'https://chrome.google.com/webstore/devconsole',
    'https://addons.mozilla.org/en-US/firefox/',
  ])('is notified on a page no screen can cover: %s', async (url) => {
    expect(await fireOn(url)).toHaveLength(1);
  });
});
