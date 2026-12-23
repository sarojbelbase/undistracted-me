/**
 * Profile switches that happen around the page: a scheduled routine, a switch
 * the worker made with no tab open, and deleting the profile in use.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const app = (path) => import(/* @vite-ignore */ `../../../app/${path}`);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** chrome.storage.local that tells its listeners, plus what a page can call. */
function chromeMock(local = {}) {
  const listeners = [];
  const data = structuredClone(local);
  const sent = [];
  return {
    data,
    sent,
    chrome: {
      runtime: { id: 'test-ext', sendMessage: vi.fn((m) => { sent.push(m); return Promise.resolve(); }) },
      tabs: { create: vi.fn(async () => ({ id: 1 })) },
      storage: {
        local: {
          get: vi.fn(async (keys) => {
            const list = keys == null ? Object.keys(data) : [].concat(keys);
            return Object.fromEntries(list.filter((k) => k in data).map((k) => [k, structuredClone(data[k])]));
          }),
          set: vi.fn(async (items) => {
            const changes = {};
            for (const [k, v] of Object.entries(items)) {
              changes[k] = { oldValue: data[k], newValue: v };
              data[k] = structuredClone(v);
            }
            queueMicrotask(() => listeners.forEach((fn) => fn(changes, 'local')));
          }),
          remove: vi.fn(async (keys) => { for (const k of [].concat(keys)) delete data[k]; }),
        },
        onChanged: { addListener: (fn) => listeners.push(fn), removeListener: () => {} },
      },
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

async function twoProfiles() {
  const { createDefaultProfile, createPresetProfile } = await app('profiles/defaults.js');
  const work = createPresetProfile('work');
  const def = createDefaultProfile();
  vi.resetModules();
  return { def, work };
}

/** A new tab: the saved profiles are in localStorage, then the store loads. */
async function openPage(mock, { profiles, activeId }) {
  vi.stubGlobal('chrome', mock.chrome);
  localStorage.setItem('undistracted_profiles', JSON.stringify({ state: { profiles, activeId }, version: 1 }));
  const { useProfilesStore } = await app('profiles/useProfilesStore.js');
  return useProfilesStore;
}

const routine = (trigger, actions) => ({
  id: 'r1', name: 'Test', enabled: true, icon: 'star', color: 'Cocoa', trigger, actions,
});
const everyDay = { type: 'schedule', time: '09:00', days: [0, 1, 2, 3, 4, 5, 6] };

describe('a scheduled routine that switches profile and then hides a widget', () => {
  const run = async (strict) => {
    const { def, work } = await twoProfiles();
    def.strict = { enabled: strict };
    def.routines = [routine(everyDay, [
      { type: 'activateProfile', params: { profileId: work.id } },
      { type: 'setWidgetVisibility', params: { instanceIds: ['clock'], show: false } },
    ])];
    const store = await openPage(chromeMock(), { profiles: [def, work], activeId: def.id });
    vi.useFakeTimers({ now: new Date(2026, 11, 21, 9, 0, 1) });
    const { initRoutinesRuntime } = await app('profiles/routinesRuntime.js');
    const widgetsOf = () => Object.fromEntries(store.getState().profiles.map((p) => [p.id, JSON.stringify(p.widgets)]));
    const before = widgetsOf();
    initRoutinesRuntime();
    await vi.advanceTimersByTimeAsync(20_000);
    const after = widgetsOf();
    return { changed: Object.keys(after).filter((id) => after[id] !== before[id]), work, store };
  };

  it('changes the profile it switched to', async () => {
    const { changed, work } = await run(false);
    expect(changed).toEqual([work.id]);
  });

  it('changes nothing when Strict mode refuses the switch', async () => {
    const { changed, store } = await run(true);
    expect(changed).toEqual([]);
    expect(store.getState().activeId).toBe('default');
  });
});

describe('turning the same profile on twice within a minute', () => {
  it('opens its page both times', async () => {
    const { def, work } = await twoProfiles();
    work.routines = [routine({ type: 'profile', time: null, days: [] }, [
      { type: 'openTab', params: { url: 'https://example.com/' } },
    ])];
    const mock = chromeMock();
    await openPage(mock, { profiles: [def, work], activeId: def.id });
    const { initRoutinesRuntime } = await app('profiles/routinesRuntime.js');
    const { applyProfile } = await app('profiles/applier.js');
    initRoutinesRuntime();

    applyProfile(work.id);
    await wait(30);
    applyProfile(def.id);
    await wait(30);
    applyProfile(work.id);
    await wait(30);

    expect(mock.chrome.tabs.create).toHaveBeenCalledTimes(2);
  });
});

describe('a switch the worker made with no tab open', () => {
  it('is kept and shown by the next tab, without running its routines again', async () => {
    const { def, work } = await twoProfiles();
    work.routines = [routine({ type: 'profile', time: null, days: [] }, [
      { type: 'openTab', params: { url: 'https://example.com/' } },
    ])];
    const mock = chromeMock({ um_profile_active: work.id });
    const store = await openPage(mock, { profiles: [def, work], activeId: def.id });
    const { initRoutinesRuntime } = await app('profiles/routinesRuntime.js');
    initRoutinesRuntime();
    await wait(50);

    expect(store.getState().activeId).toBe(work.id);
    expect(mock.data.um_profile_active).toBe(work.id);
    expect(mock.chrome.tabs.create).not.toHaveBeenCalled();
  });

  it('is ignored when it names a profile that is gone', async () => {
    const { def, work } = await twoProfiles();
    const mock = chromeMock({ um_profile_active: 'deleted' });
    const store = await openPage(mock, { profiles: [def, work], activeId: work.id });
    await wait(50);

    expect(store.getState().activeId).toBe(work.id);
    expect(mock.data.um_profile_active).toBe(work.id);
  });
});

describe('deleting the profile in use', () => {
  const inUse = async (strict) => {
    const { def, work } = await twoProfiles();
    work.blocking = { sites: ['x.com'], mode: 'while-active' };
    work.quiet = true;
    work.strict = { enabled: strict };
    const mock = chromeMock();
    const store = await openPage(mock, { profiles: [def, work], activeId: def.id });
    const { applyProfile } = await app('profiles/applier.js');
    applyProfile(work.id);
    await wait(30);
    store.getState().deleteProfile(work.id);
    await wait(30);
    return { mock, store, work };
  };

  it('takes its block list and quiet flag with it', async () => {
    const { mock } = await inUse(false);

    expect(mock.data.um_profile_active).toBe('default');
    expect(mock.data.um_profile_active_blocking).toEqual({ id: 'default', sites: [], mode: 'while-active' });
    expect(mock.data.um_profile_active_quiet).toBe(false);
    expect(mock.sent.at(-1)).toEqual({ type: 'PROFILE_ACTIVATED', id: 'default' });
  });

  it('is refused under Strict mode', async () => {
    const { mock, store, work } = await inUse(true);

    expect(store.getState().activeId).toBe(work.id);
    expect(store.getState().profiles.some((p) => p.id === work.id)).toBe(true);
    expect(mock.data.um_profile_active_blocking.sites).toEqual(['x.com']);
  });
});
