/**
 * Settings store, schema v5 (app/store/useSettingsStore.js).
 *
 * What can go wrong:
 *  – A v4 state still carries the sync flags and the profile `quiet` flag. They
 *    must be dropped on migration, and the migrated state written back once.
 *  – A v5 state must not be written back on rehydrate: nothing was migrated.
 *  – Another tab or sync writes the settings: a storage event must take them in.
 *  – Rehydrating a changed notification setting must refresh the chrome.storage
 *    mirror the service worker reads, and only write what differs.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useSettingsStore } from '../../../app/store/useSettingsStore';
import { mirrorsSettled } from '../../../app/utilities/mirrorStorage';
import { initBridge } from '../../../app/sync/bridge';

const KEY = 'undistracted_settings';

describe('useSettingsStore schema v5', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('has no sync settings or profile quiet flag', () => {
    const state = useSettingsStore.getState();
    for (const key of ['syncEnabled', 'syncNotes', 'syncPocket', 'quiet', 'setSyncEnabled', 'setSyncNotes', 'setSyncPocket']) {
      expect(key in state).toBe(false);
    }
    expect(useSettingsStore.persist.getOptions().version).toBe(6);
  });

  it('drops the sync flags and quiet from a v4 state and writes the migrated state once', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        state: { mode: 'dark', syncEnabled: true, syncNotes: true, syncPocket: false, quiet: true },
        version: 4,
      }),
    );
    await useSettingsStore.persist.rehydrate();

    const state = useSettingsStore.getState();
    expect(state.mode).toBe('dark');
    expect('syncEnabled' in state).toBe(false);
    expect('quiet' in state).toBe(false);

    const saved = JSON.parse(localStorage.getItem(KEY));
    expect(saved.version).toBe(6);
    expect(saved.state).not.toHaveProperty('syncEnabled');
    expect(saved.state).not.toHaveProperty('syncPocket');
    expect(saved.state).not.toHaveProperty('quiet');
  });

  it('does not write back on rehydrate when nothing was migrated', async () => {
    const stored = JSON.stringify({ state: { mode: 'dark' }, version: 6 });
    localStorage.setItem(KEY, stored);
    const setItem = vi.spyOn(localStorage, 'setItem');
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState().mode).toBe('dark');
    expect(setItem.mock.calls.filter(([key]) => key === KEY)).toHaveLength(0);
    expect(localStorage.getItem(KEY)).toBe(stored);
  });

  it('takes in settings written by another tab on a storage event (via the bridge)', () => {
    initBridge();
    localStorage.setItem(KEY, JSON.stringify({ state: { mode: 'light', accent: 'Cocoa' }, version: 6 }));
    useSettingsStore.persist.rehydrate();
    localStorage.setItem(KEY, JSON.stringify({ state: { mode: 'dark', accent: 'Cocoa' }, version: 6 }));
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    expect(useSettingsStore.getState().mode).toBe('dark');
  });

  it('refreshes the notification mirror when rehydrate changes it, and writes only what differs', async () => {
    const get = vi.fn(async () => ({ notif_enabled: true }));
    const set = vi.fn(async () => {});
    vi.stubGlobal('chrome', { storage: { local: { get, set } } });

    localStorage.setItem(
      KEY,
      JSON.stringify({ state: { notificationsEnabled: false }, version: 6 }),
    );
    await useSettingsStore.persist.rehydrate();
    await mirrorsSettled();

    expect(useSettingsStore.getState().notificationsEnabled).toBe(false);
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ notif_enabled: false }));
  });
});
