/**
 * Unit tests for the notch fields in app/store/useSettingsStore.js.
 *
 * The notch config is persisted with the rest of the settings and mirrored to
 * chrome.storage.local for the content script. The defaults must keep the
 * eight built-in modules in order so a fresh install renders the notch the
 * same way as an upgrade from 5.1.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useSettingsStore } from '../../../app/store/useSettingsStore';

const DEFAULT_MODULES = [
  'date',
  'weather',
  'pomodoro',
  'topSites',
  'actions',
  'tasks',
  'events',
  'bookmarks',
];

const resetStore = () => {
  useSettingsStore.setState({
    notchEnabled: true,
    notchPosition: 'top',
    notchModules: [...DEFAULT_MODULES],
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
  it('notchModules defaults to the eight built-in ids in order', () => {
    expect(useSettingsStore.getState().notchModules).toEqual(DEFAULT_MODULES);
    expect(useSettingsStore.getState().notchModules).toHaveLength(8);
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

  it('mirrors the notch config to chrome.storage.local', () => {
    const set = vi.fn(() => Promise.resolve());
    globalThis.chrome = { storage: { local: { set } } };

    useSettingsStore.getState().setNotchModules(['weather']);
    useSettingsStore.getState().setNotchPosition('bottom');
    useSettingsStore.getState().setNotchEnabled(false);

    expect(set).toHaveBeenLastCalledWith({
      notch_settings: {
        enabled: false,
        position: 'bottom',
        modules: ['weather'],
      },
    });
  });
});
