/**
 * The service worker and profiles: it cannot switch, so it asks a page. What it
 * holds or fetches for one profile must not reach the next one.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

// Monday 21 December 2026, 10:00:05 local.
const NOW = new Date(2026, 11, 21, 10, 0, 5);

const registry = (activeId) => ({
  v: 1,
  activeId,
  items: [{ id: 'home', name: 'Personal' }, { id: 'work', name: 'Work' }],
});
const tokens = (who) => ({ access_token: who, refresh_token: `r-${who}`, expires_at: NOW.getTime() + 3_600_000 });
const switchTo = (profileId) => ({
  id: 'r1',
  enabled: true,
  trigger: { type: 'schedule', time: '10:00', days: [1] },
  actions: [
    { type: 'activateProfile', params: { profileId } },
    { type: 'openTab', params: { url: 'https://example.com/' } },
  ],
});
const rule = (id) => ({ id, priority: 1, action: { type: 'block' }, condition: { urlFilter: `||s${id}.example/` } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a routine that switches profile', () => {
  it('leaves a request, after its other actions', async () => {
    const mock = createChromeMock({ local: { um_profiles: registry('home'), um_routines_sw: [switchTo('work')] } });
    let openedAtRequest = null;
    const { set } = mock.chrome.storage.local;
    mock.chrome.storage.local.set = vi.fn((items, cb) => {
      if (items.um_profile_request) openedAtRequest = mock.openedTabs.length;
      return set(items, cb);
    });

    await loadWorker(mock);

    expect(mock.local.um_profile_request).toEqual({ id: 'work', at: NOW.getTime(), source: 'routine' });
    expect(openedAtRequest).toBe(1);
    expect(mock.local.um_profiles.activeId).toBe('home');
  });

  it.each(['home', 'gone'])('asks for nothing when the target is %s', async (id) => {
    const mock = createChromeMock({ local: { um_profiles: registry('home'), um_routines_sw: [switchTo(id)] } });
    await loadWorker(mock);
    expect(mock.local.um_profile_request).toBeUndefined();
    expect(mock.openedTabs).toHaveLength(1);
  });
});

describe('a calendar fetch that a switch overtakes', () => {
  const prefetch = async (duringFetch) => {
    const mock = createChromeMock({ local: { um_profiles: registry('home'), google_tokens: tokens('a') } });
    await loadWorker(mock);
    vi.stubGlobal('fetch', vi.fn(async () => {
      await duringFetch(mock);
      return { ok: true, status: 200, json: async () => ({ items: [] }) };
    }));
    mock.fireAlarm('UM_PREFETCH');
    await settle();
    return mock;
  };

  it('is saved when nothing changed', async () => {
    const mock = await prefetch(() => {});
    expect(mock.local.gcal_events_cache).toEqual([]);
  });

  it('is dropped when the active profile changed', async () => {
    const mock = await prefetch((m) => m.chrome.storage.local.set({ um_profiles: registry('work') }));
    expect(mock.local.gcal_events_cache).toBeUndefined();
  });

  it('is dropped when only the sign-in changed yet', async () => {
    const mock = await prefetch((m) => m.chrome.storage.local.set({ google_tokens: tokens('b') }));
    expect(mock.local.gcal_events_cache).toBeUndefined();
  });
});

describe('what the worker holds in memory', () => {
  it('is read again for the new profile', async () => {
    const event = (title) => JSON.stringify([{ id: title, title, startDate: '2026-12-21', startTime: '11:00' }]);
    const mock = createChromeMock({ local: { um_profiles: registry('home'), widget_events: event('Old') } });
    await loadWorker(mock);
    mock.fireAlarm('UM_TICK');
    await settle();
    expect(mock.local.um_notch_events[0].title).toBe('Old');

    await mock.chrome.storage.local.set({ widget_events: event('New'), notif_enabled: false });
    await mock.chrome.storage.local.remove('notif_enabled'); // the next profile never set it
    await mock.chrome.storage.local.set({ um_profiles: registry('work') });
    await settle();

    expect(mock.local.um_notch_events[0].title).toBe('New');
    await mock.message({ type: 'POMODORO_DONE' });
    await settle();
    expect(mock.notifications.map((n) => n.id)).toEqual(['pomodoro_done']);
  });
});

describe('blocking rules left by an older version', () => {
  it('are removed on update, and only those', async () => {
    const mock = createChromeMock({ local: { um_profile_rules: { 2000: 'work' } } });
    await mock.chrome.declarativeNetRequest.updateDynamicRules({ addRules: [rule(1000), rule(2000), rule(2999), rule(3000)] });
    await loadWorker(mock);

    mock.chrome.runtime.onInstalled.dispatch({ reason: 'update' });
    await settle();

    expect(mock.rules().map((r) => r.id).filter((id) => id !== 3000)).toEqual([1000]);
    expect(mock.rules().some((r) => r.id === 2000 || r.id === 2999)).toBe(false);
    expect(mock.local.um_profile_rules).toBeUndefined();
  });
});
