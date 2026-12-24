/**
 * Page-fired routines with several tabs open: what reaches outside the tab runs
 * once, what only changes the page runs in each, and the worker's actions are
 * left to the worker. After a switch one tab runs the `profile` routines.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let createTab;

/** A fresh copy of the runtime and its stores, as one more open tab has them. */
async function openTab(routines) {
  vi.resetModules();
  const runtime = await import('../../../app/profiles/routinesRuntime.js');
  const { useProfilesStore } = await import('../../../app/profiles/useProfilesStore.js');
  const { useRoutinesStore } = await import('../../../app/profiles/useRoutinesStore.js');
  const { useSettingsStore } = await import('../../../app/store/useSettingsStore.js');
  useRoutinesStore.setState({ routines });
  return { runtime, profiles: useProfilesStore, settings: useSettingsStore };
}

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

const routine = (trigger, actions) => ({ id: 'r1', enabled: true, trigger, actions });
const open = { type: 'openTab', params: { url: 'https://example.com/' } };
const dark = { type: 'setTheme', params: { mode: 'dark' } };

beforeEach(() => {
  localStorage.clear();
  createTab = vi.fn(async () => ({ id: 1 }));
  vi.stubGlobal('chrome', {
    runtime: { id: 'test-ext', sendMessage: vi.fn() },
    tabs: { create: createTab },
    storage: {
      local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
      onChanged: { addListener: vi.fn() },
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('profile routines after a switch', () => {
  const routines = [routine({ type: 'profile' }, [open, dark])];
  const arrive = async (list = routines) => {
    const tab = await openTab(list);
    tab.settings.setState({ mode: 'light' });
    tab.runtime.initRoutinesRuntime();
    await flush();
    return tab;
  };

  it('run in one tab and take the mark with them', async () => {
    localStorage.setItem('um_ws_arrived', 'home');
    const first = await arrive();
    const second = await arrive();

    expect(createTab).toHaveBeenCalledTimes(1);
    expect(first.settings.getState().mode).toBe('dark');
    expect(second.settings.getState().mode).toBe('light');
    expect(localStorage.getItem('um_ws_arrived')).toBeNull();
  });

  it('do not run on an ordinary new tab', async () => {
    await arrive();
    expect(createTab).not.toHaveBeenCalled();
  });

  it('leave a mark meant for another profile', async () => {
    localStorage.setItem('um_ws_arrived', 'other');
    await arrive();
    expect(createTab).not.toHaveBeenCalled();
    expect(localStorage.getItem('um_ws_arrived')).toBe('other');
  });

  it('never switch profile', async () => {
    localStorage.setItem('um_ws_arrived', 'home');
    const tab = await openTab([
      routine({ type: 'profile' }, [{ type: 'activateProfile', params: { profileId: 'work' } }, dark]),
    ]);
    const switchTo = vi.fn(async () => true);
    tab.profiles.setState({ profiles: [{ id: 'home' }, { id: 'work' }], activeId: 'home', switchTo });
    tab.runtime.initRoutinesRuntime();
    await flush();
    expect(switchTo).not.toHaveBeenCalled();
  });
});

describe('schedule routines in the extension', () => {
  it('leaves opening tabs to the worker and runs the rest', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 21, 9, 0, 1) });
    const tab = await openTab([
      routine({ type: 'schedule', time: '09:00', days: [0, 1, 2, 3, 4, 5, 6] }, [open, dark]),
    ]);
    tab.settings.setState({ mode: 'light' });
    tab.runtime.initRoutinesRuntime();
    await vi.advanceTimersByTimeAsync(20_000);

    expect(tab.settings.getState().mode).toBe('dark');
    expect(createTab).not.toHaveBeenCalled();
  });
});

describe('battery routines', () => {
  const routines = [routine({ type: 'battery', level: 20 }, [open])];
  let battery;
  let listeners;

  beforeEach(() => {
    listeners = [];
    battery = { level: 0.1, charging: false };
    vi.stubGlobal('navigator', {
      getBattery: async () => ({
        get level() { return battery.level; },
        get charging() { return battery.charging; },
        addEventListener: (_type, fn) => listeners.push(fn),
      }),
    });
  });

  const tabWithRuntime = async () => {
    const tab = await openTab(routines);
    tab.runtime.initRoutinesRuntime();
    await flush();
    return tab;
  };

  it('is not asked for until a routine needs it', async () => {
    const getBattery = vi.fn(async () => ({ level: 1, charging: true, addEventListener: () => {} }));
    vi.stubGlobal('navigator', { getBattery });
    const tab = await openTab([routine({ type: 'profile' }, [open])]);
    tab.runtime.initRoutinesRuntime();
    await flush();
    expect(getBattery).not.toHaveBeenCalled();
  });

  it('runs once however many tabs open while the battery stays low', async () => {
    await tabWithRuntime();
    await tabWithRuntime();
    await tabWithRuntime();

    expect(createTab).toHaveBeenCalledTimes(1);
  });

  it('runs again after the level recovered and dropped', async () => {
    await tabWithRuntime();
    battery.level = 0.9;
    listeners[0]();
    await flush();
    battery.level = 0.1;
    listeners[0]();
    await flush();

    expect(createTab).toHaveBeenCalledTimes(2);
  });
});
