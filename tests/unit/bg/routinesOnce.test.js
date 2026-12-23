/**
 * A scheduled or site triggered routine runs once, however often the service
 * worker is stopped and started while it is due.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

// Monday 21 December 2026, 10:00:05 local.
const AT_TEN = new Date(2026, 11, 21, 10, 0, 5);

const openTab = (id, trigger) => ({
  id,
  enabled: true,
  trigger,
  actions: [{ type: 'openTab', params: { url: `https://${id}.example/` } }],
});

const scheduled = openTab('morning', { type: 'schedule', time: '10:00', days: [0, 1, 2, 3, 4, 5, 6] });
const onSite = openTab('focus', { type: 'app', url: 'news.example' });
const schedules = (...routines) => [{ id: 'p1', order: 0, routines }];

const opened = (mock) => mock.openedTabs.map((t) => t.url);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AT_TEN);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('routines fired by the service worker', () => {
  it('opens one tab when the worker starts four times in the scheduled minute', async () => {
    const mock = createChromeMock({ local: { um_profile_schedules: schedules(scheduled) } });
    for (let i = 0; i < 4; i += 1) {
      vi.setSystemTime(new Date(AT_TEN.getTime() + i * 12_000));
      await loadWorker(mock);
    }
    expect(opened(mock)).toEqual(['https://morning.example/']);
  });

  it('runs again the next day', async () => {
    const mock = createChromeMock({ local: { um_profile_schedules: schedules(scheduled) } });
    await loadWorker(mock);
    vi.setSystemTime(new Date(2026, 11, 22, 10, 0, 1));
    await loadWorker(mock);
    expect(opened(mock)).toHaveLength(2);
  });

  it('still shows the run in the last run record', async () => {
    const mock = createChromeMock({ local: { um_profile_schedules: schedules(scheduled) } });
    await loadWorker(mock);
    expect(mock.local.um_routine_last_run.morning).toBe(Date.now());
  });

  it('keeps the site trigger cooldown across a restart', async () => {
    const mock = createChromeMock({ local: { um_profile_schedules: schedules(onSite) } });
    const visit = async () => {
      mock.chrome.tabs.onUpdated.dispatch(1, { status: 'complete' }, { id: 1, active: true, url: 'https://news.example/a' });
      await settle();
    };

    await loadWorker(mock);
    await visit();
    vi.setSystemTime(new Date(AT_TEN.getTime() + 40_000));
    await loadWorker(mock);
    await visit();
    expect(opened(mock)).toEqual(['https://focus.example/']);

    vi.setSystemTime(new Date(AT_TEN.getTime() + 61_000));
    await loadWorker(mock);
    await visit();
    expect(opened(mock)).toHaveLength(2);
  });

  it('fires once when the tab update and the tab switch arrive together', async () => {
    const mock = createChromeMock({
      local: { um_profile_schedules: schedules(onSite) },
      tabs: [{ id: 1, active: true, url: 'https://news.example/a' }],
    });
    await loadWorker(mock);
    mock.chrome.tabs.onUpdated.dispatch(1, { status: 'complete' }, { id: 1, active: true, url: 'https://news.example/a' });
    mock.chrome.tabs.onActivated.dispatch({ tabId: 1 });
    await settle();
    expect(opened(mock)).toHaveLength(1);
  });
});
