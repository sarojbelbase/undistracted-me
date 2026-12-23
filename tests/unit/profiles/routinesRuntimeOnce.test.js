/**
 * Page-fired routines with several tabs open: what reaches outside the tab runs
 * once, what only changes the page runs in each, and the worker's actions are
 * left to the worker.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let createTab;

/** A fresh copy of the runtime and its stores, as one more open tab has them. */
async function openTab(routines) {
  vi.resetModules();
  const runtime = await import('../../../app/profiles/routinesRuntime.js');
  const { useProfilesStore } = await import('../../../app/profiles/useProfilesStore.js');
  const { useSettingsStore } = await import('../../../app/store/useSettingsStore.js');
  const [profile] = useProfilesStore.getState().profiles;
  useProfilesStore.setState({ profiles: [{ ...profile, routines }], activeId: profile.id });
  return { runtime, profileId: profile.id, settings: useSettingsStore };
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

describe('profile routines with two tabs open', () => {
  it('opens the page once and themes both tabs', async () => {
    const routines = [routine({ type: 'profile' }, [open, dark])];
    const first = await openTab(routines);
    first.runtime.runProfileRoutines(first.profileId);
    await flush();
    const second = await openTab(routines);
    second.settings.setState({ mode: 'light' });
    second.runtime.runProfileRoutines(second.profileId);
    await flush();

    expect(createTab).toHaveBeenCalledTimes(1);
    expect(second.settings.getState().mode).toBe('dark');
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
