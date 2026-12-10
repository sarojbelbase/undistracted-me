/**
 * Unit tests for the notch fields in app/store/useSettingsStore.js.
 *
 * The notch config is persisted with the rest of the settings and mirrored to
 * chrome.storage.local for the content script. The defaults come from
 * notchModel.js (single source of truth) and the mirror carries the full
 * five-field schema: { enabled, position, modules, options, behavior }.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useSettingsStore } from '../../../app/store/useSettingsStore';
import { DEFAULT_MODULES, DEFAULT_BEHAVIOR } from '../../../app/content/notchModel';

const resetStore = () => {
  useSettingsStore.setState({
    notchEnabled: true,
    notchPosition: 'top',
    notchModules: [...DEFAULT_MODULES],
    notchOptions: {},
    notchBehavior: { ...DEFAULT_BEHAVIOR },
  });
};

beforeEach(() => {
  localStorage.clear();
  delete globalThis.chrome;
  resetStore();
});

afterEach(() => {
  localStorage.clear();
  delete globalThis.chrome;
  vi.restoreAllMocks();
});

describe('notch settings defaults', () => {
  it('notchModules defaults to the ten built-in ids in order', () => {
    expect(useSettingsStore.getState().notchModules).toEqual(DEFAULT_MODULES);
    expect(useSettingsStore.getState().notchModules).toHaveLength(10);
  });

  it('notchOptions defaults to an empty object', () => {
    expect(useSettingsStore.getState().notchOptions).toEqual({});
  });

  it('notchBehavior defaults to the three DEFAULT_BEHAVIOR fields', () => {
    expect(useSettingsStore.getState().notchBehavior).toEqual(DEFAULT_BEHAVIOR);
    expect(Object.keys(useSettingsStore.getState().notchBehavior)).toHaveLength(3);
  });

  it('notchPosition defaults to top', () => {
    expect(useSettingsStore.getState().notchPosition).toBe('top');
  });

  it('notchEnabled defaults to true', () => {
    expect(useSettingsStore.getState().notchEnabled).toBe(true);
  });
});

describe('notch settings actions', () => {
  it('setNotchModules replaces the enabled module list', () => {
    useSettingsStore.getState().setNotchModules(['weather', 'tasks']);

    expect(useSettingsStore.getState().notchModules).toEqual(['weather', 'tasks']);
  });

  it('setNotchModules accepts an empty list', () => {
    useSettingsStore.getState().setNotchModules([]);

    expect(useSettingsStore.getState().notchModules).toEqual([]);
  });

  it('setNotchPosition accepts the four supported positions', () => {
    for (const position of ['top', 'bottom', 'left', 'right']) {
      useSettingsStore.getState().setNotchPosition(position);
      expect(useSettingsStore.getState().notchPosition).toBe(position);
    }
  });

  it('setNotchEnabled toggles the master switch', () => {
    useSettingsStore.getState().setNotchEnabled(false);
    expect(useSettingsStore.getState().notchEnabled).toBe(false);
  });

  it('setNotchOptions merges a per-module patch into the options map', () => {
    useSettingsStore.getState().setNotchOptions('tasks', { count: 2 });

    expect(useSettingsStore.getState().notchOptions).toEqual({ tasks: { count: 2 } });
  });

  it('setNotchOptions merges into an existing per-module patch without clobbering', () => {
    useSettingsStore.getState().setNotchOptions('tasks', { count: 2 });
    useSettingsStore.getState().setNotchOptions('tasks', { dueOnly: true });

    expect(useSettingsStore.getState().notchOptions).toEqual({
      tasks: { count: 2, dueOnly: true },
    });
  });

  it('setNotchBehavior merges a behavior patch', () => {
    useSettingsStore.getState().setNotchBehavior({ density: 'compact' });

    expect(useSettingsStore.getState().notchBehavior).toEqual({
      ...DEFAULT_BEHAVIOR,
      density: 'compact',
    });
  });
});

describe('notch settings mirror', () => {
  it('mirrors the full config to chrome.storage.local', () => {
    const set = vi.fn(() => Promise.resolve());
    globalThis.chrome = { storage: { local: { set } } };

    useSettingsStore.getState().setNotchModules(['weather']);
    useSettingsStore.getState().setNotchPosition('bottom');
    useSettingsStore.getState().setNotchOptions('tasks', { count: 2 });
    useSettingsStore.getState().setNotchBehavior({ density: 'compact' });
    useSettingsStore.getState().setNotchEnabled(false);

    expect(set).toHaveBeenLastCalledWith({
      notch_settings: {
        enabled: false,
        position: 'bottom',
        modules: ['weather'],
        options: { tasks: { count: 2 } },
        behavior: { ...DEFAULT_BEHAVIOR, density: 'compact' },
      },
    });
  });

  it('setNotchOptions mirrors the updated options object', () => {
    const set = vi.fn(() => Promise.resolve());
    globalThis.chrome = { storage: { local: { set } } };

    useSettingsStore.getState().setNotchOptions('tasks', { count: 2 });

    expect(set).toHaveBeenLastCalledWith({
      notch_settings: {
        enabled: true,
        position: 'top',
        modules: DEFAULT_MODULES,
        options: { tasks: { count: 2 } },
        behavior: DEFAULT_BEHAVIOR,
      },
    });
  });

  it('setNotchBehavior mirrors the updated behavior object', () => {
    const set = vi.fn(() => Promise.resolve());
    globalThis.chrome = { storage: { local: { set } } };

    useSettingsStore.getState().setNotchBehavior({ density: 'compact' });

    expect(set).toHaveBeenLastCalledWith({
      notch_settings: {
        enabled: true,
        position: 'top',
        modules: DEFAULT_MODULES,
        options: {},
        behavior: { ...DEFAULT_BEHAVIOR, density: 'compact' },
      },
    });
  });
});

describe('notch settings migration', () => {
  it('migrates a persisted 5.2.0 notch state on rehydrate', async () => {
    localStorage.setItem(
      'undistracted_settings',
      JSON.stringify({
        state: {
          notchModules: [
            'date',
            'weather',
            'pomodoro',
            'topSites',
            'actions',
            'tasks',
            'events',
            'bookmarks',
            'legacyModule',
          ],
          notchEnabled: true,
          notchPosition: 'top',
        },
        version: 1,
      }),
    );
    await useSettingsStore.persist.rehydrate();

    const s = useSettingsStore.getState();
    expect(s.notchModules).toEqual([
      'date',
      'weather',
      'pomodoro',
      'topSites',
      'actions',
      'tasks',
      'events',
      'bookmarks',
      'alerts',
      'media',
      'budget',
    ]);
    expect(s.notchOptions).toEqual({});
    expect(s.notchBehavior).toEqual(DEFAULT_BEHAVIOR);
    expect(s.notchEnabled).toBe(true);
    expect(s.notchPosition).toBe('top');
  });

  it('does not resurrect modules a v2 user turned off', async () => {
    // Absence from notchModules is how the settings tab records a disabled
    // module, so the v2 append must not run again for a v2 state.
    localStorage.setItem(
      'undistracted_settings',
      JSON.stringify({
        state: {
          notchModules: ['date', 'weather', 'pomodoro', 'tasks', 'events'],
          notchEnabled: true,
          notchPosition: 'top',
          lookAwayInterval: 1,
        },
        version: 2,
      }),
    );
    await useSettingsStore.persist.rehydrate();

    const s = useSettingsStore.getState();
    expect(s.notchModules).toEqual(['date', 'weather', 'pomodoro', 'tasks', 'events']);
    // The v1 interval fix must not run either: a v2 user who picked 1 keeps it.
    expect(s.lookAwayInterval).toBe(1);
  });
});
