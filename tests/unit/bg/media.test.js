/**
 * The notch and the media widget control a tab through the worker, which Chrome
 * stops after about 30 seconds: what plays must still be known when it wakes.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

const SAVED = [{ tabId: 1, title: 'One' }, { tabId: 2, title: 'Two' }];

function browser() {
  const mock = createChromeMock({ local: { chrome_media_sessions: SAVED }, tabs: [{ id: 1 }, { id: 2 }] });
  mock.chrome.tabs.sendMessage.mockImplementation(() => Promise.resolve());
  return mock;
}

const saved = (mock) => mock.local.chrome_media_sessions.map((s) => s.tabId);
const update = (mock, tabId) =>
  mock.message({ type: 'MEDIA_SESSION_UPDATE', data: { title: 'New' } }, { id: 'test-ext', tab: { id: tabId } });

afterEach(() => vi.unstubAllGlobals());

describe('browser media after the worker slept', () => {
  it('passes play and pause on', async () => {
    const mock = await loadWorker(browser());

    await mock.message({ type: 'CHROME_MEDIA_ACTION', tabId: 2, action: 'pause' });
    await settle();

    expect(mock.chrome.tabs.sendMessage).toHaveBeenCalledWith(2, { type: 'MEDIA_ACTION', action: 'pause' });
  });

  it('keeps the other tabs when one of them reports', async () => {
    const mock = await loadWorker(browser());

    await update(mock, 2);
    await settle();

    expect(saved(mock)).toEqual([2, 1]);
  });

  it('drops a closed tab', async () => {
    const mock = await loadWorker(browser());

    mock.chrome.tabs.onRemoved.dispatch(1);
    await settle();

    expect(saved(mock)).toEqual([2]);
  });

  it('forgets what played before the browser was restarted', async () => {
    const mock = browser();
    mock.setTabs([]);
    await loadWorker(mock);

    mock.chrome.runtime.onStartup.dispatch();
    await settle();

    expect(saved(mock)).toEqual([]);
  });

  it('holds what arrives until the saved sessions are read', async () => {
    const mock = browser();
    const read = mock.chrome.storage.local.get.getMockImplementation();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    mock.chrome.storage.local.get.mockImplementation((keys, cb) =>
      keys === 'chrome_media_sessions' ? gate.then(() => read(keys, cb)) : read(keys, cb));
    await loadWorker(mock);

    await update(mock, 2);
    await settle();
    release();
    await settle();

    expect(saved(mock)).toEqual([2, 1]);
  });
});
