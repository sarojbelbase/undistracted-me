/**
 * Tests for app/profiles/useProfilesStore.js and app/profiles/activeProfile.js.
 *
 * What can go wrong:
 *  – First run does not seed exactly one Default profile.
 *  – addProfile from a preset key or raw def produces invalid state, or a
 *    repeated preset collides on its fixed id.
 *  – updateProfile lets invalid patch data into the store instead of
 *    normalizing it away.
 *  – deleteProfile leaves a dangling active id instead of falling back to Default.
 *  – The active id is not persisted, so it does not survive a reload.
 *  – getActiveProfileSync returns undefined instead of Default when idle.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore.js';
import { getActiveProfileSync } from '../../../app/profiles/activeProfile.js';
import { mirrorsSettled } from '../../../app/utilities/mirrorStorage.js';
import {
  createDefaultProfile,
  createPresetProfile,
  DEFAULT_PROFILE_ID,
} from '../../../app/profiles/defaults.js';

const resetStore = () => {
  localStorage.clear();
  useProfilesStore.setState({ profiles: [createDefaultProfile()], activeId: DEFAULT_PROFILE_ID });
};

beforeEach(() => resetStore());
afterEach(() => localStorage.clear());

// ────────────────────────────────────────────────────────────────────────────
// Seed / initial state
// ────────────────────────────────────────────────────────────────────────────

describe('initial state', () => {
  it('seeds exactly one Default profile', () => {
    const { profiles, activeId } = useProfilesStore.getState();
    expect(profiles).toHaveLength(1);
    expect(profiles[0].id).toBe(DEFAULT_PROFILE_ID);
    expect(profiles[0].isDefault).toBe(true);
    expect(activeId).toBe(DEFAULT_PROFILE_ID);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// addProfile
// ────────────────────────────────────────────────────────────────────────────

describe('addProfile', () => {
  it('adds a profile from a preset key', () => {
    useProfilesStore.getState().addProfile('work');
    const { profiles } = useProfilesStore.getState();
    expect(profiles).toHaveLength(2);
    const added = profiles.find((p) => p.id === 'preset_work');
    expect(added).toBeTruthy();
    expect(added.name).toBe('Work');
    expect(added.blocking.sites).toContain('youtube.com');
  });

  it('adds a profile from a raw def', () => {
    useProfilesStore.getState().addProfile({ id: 'custom', name: 'Custom', color: 'Rose', icon: 'star' });
    const added = useProfilesStore.getState().profiles.find((p) => p.id === 'custom');
    expect(added).toBeTruthy();
    expect(added.name).toBe('Custom');
    expect(added.color).toBe('Rose');
  });

  it('ignores an unknown preset key', () => {
    useProfilesStore.getState().addProfile('nope');
    expect(useProfilesStore.getState().profiles).toHaveLength(1);
  });

  it('ignores an invalid raw def', () => {
    useProfilesStore.getState().addProfile({ name: 'no id' });
    useProfilesStore.getState().addProfile(null);
    useProfilesStore.getState().addProfile(42);
    expect(useProfilesStore.getState().profiles).toHaveLength(1);
  });

  it('adding the same preset twice yields unique ids', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().addProfile('work');
    const works = useProfilesStore.getState().profiles.filter((p) => p.name === 'Work');
    expect(works).toHaveLength(2);
    expect(works[0].id).not.toBe(works[1].id);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// updateProfile
// ────────────────────────────────────────────────────────────────────────────

describe('updateProfile', () => {
  it('normalizes invalid data away', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().updateProfile('preset_work', {
      name: 123, // not a string → 'Profile'
      color: 'not-a-color', // unknown → 'Cocoa'
      focus: { searchBar: 'yes' }, // not a boolean → undefined (inherit)
    });
    const updated = useProfilesStore.getState().profiles.find((p) => p.id === 'preset_work');
    expect(updated.name).toBe('Profile');
    expect(updated.color).toBe('Cocoa');
    expect(updated.focus.searchBar).toBeUndefined();
  });

  it('deep-merges the patch so untouched nested fields survive', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().updateProfile('preset_work', {
      focus: { panels: { stock: true } },
    });
    const updated = useProfilesStore.getState().profiles.find((p) => p.id === 'preset_work');
    expect(updated.focus.panels.stock).toBe(true);
    expect(updated.focus.panels.pomodoro).toBe(true); // preserved from preset
    expect(updated.focus.tasks).toBe(true); // preserved from preset
  });

  it('stamps updatedAt on a valid update', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().updateProfile('preset_work', { name: 'Deep Work' });
    const updated = useProfilesStore.getState().profiles.find((p) => p.id === 'preset_work');
    expect(updated.updatedAt).toBeGreaterThan(0);
  });

  it('is a no-op for an unknown id', () => {
    useProfilesStore.getState().updateProfile('ghost', { name: 'X' });
    expect(useProfilesStore.getState().profiles).toHaveLength(1);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// deleteProfile
// ────────────────────────────────────────────────────────────────────────────

describe('deleteProfile', () => {
  it('falls back to Default when the active profile is deleted', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().setActiveId('preset_work');
    useProfilesStore.getState().deleteProfile('preset_work');
    expect(useProfilesStore.getState().activeId).toBe(DEFAULT_PROFILE_ID);
    expect(useProfilesStore.getState().profiles.some((p) => p.id === 'preset_work')).toBe(false);
  });

  it('keeps the active id when deleting a non-active profile', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().addProfile('study');
    useProfilesStore.getState().setActiveId('preset_study');
    useProfilesStore.getState().deleteProfile('preset_work');
    expect(useProfilesStore.getState().activeId).toBe('preset_study');
  });

  it('refuses to delete the built-in Default profile', () => {
    useProfilesStore.getState().deleteProfile(DEFAULT_PROFILE_ID);
    expect(useProfilesStore.getState().profiles.some((p) => p.id === DEFAULT_PROFILE_ID)).toBe(true);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// setProfiles / reset
// ────────────────────────────────────────────────────────────────────────────

describe('setProfiles and reset', () => {
  it('setProfiles replaces the list and guarantees a Default', () => {
    useProfilesStore.getState().setProfiles([createPresetProfile('work'), { id: 'x', name: 'X' }]);
    const { profiles, activeId } = useProfilesStore.getState();
    expect(profiles.some((p) => p.id === 'preset_work')).toBe(true);
    expect(profiles.some((p) => p.id === DEFAULT_PROFILE_ID)).toBe(true);
    expect(activeId).toBe(DEFAULT_PROFILE_ID);
  });

  it('reset returns to a single Default profile', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().setActiveId('preset_work');
    useProfilesStore.getState().reset();
    const { profiles, activeId } = useProfilesStore.getState();
    expect(profiles).toHaveLength(1);
    expect(profiles[0].id).toBe(DEFAULT_PROFILE_ID);
    expect(activeId).toBe(DEFAULT_PROFILE_ID);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// Persistence (active id survives a reload)
// ────────────────────────────────────────────────────────────────────────────

describe('persistence', () => {
  it('persists the active id so it survives a simulated reload', async () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().setActiveId('preset_work');

    const persisted = localStorage.getItem('undistracted_profiles');
    expect(persisted).toBeTruthy();
    expect(JSON.parse(persisted).state.activeId).toBe('preset_work');

    // Simulate a fresh load: reset in-memory, restore the persisted snapshot,
    // then rehydrate from localStorage.
    useProfilesStore.setState({ profiles: [createDefaultProfile()], activeId: DEFAULT_PROFILE_ID });
    localStorage.setItem('undistracted_profiles', persisted);
    await useProfilesStore.persist.rehydrate();

    expect(useProfilesStore.getState().activeId).toBe('preset_work');
    expect(useProfilesStore.getState().profiles.some((p) => p.id === 'preset_work')).toBe(true);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// Quiet mirror (P1-06)
// ────────────────────────────────────────────────────────────────────────────

describe('quiet mirror', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('mirrors quiet=true to chrome.storage.local on rehydration for a quiet active profile', async () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });

    const quiet = createPresetProfile('quiet');
    const persisted = JSON.stringify({
      state: { profiles: [createDefaultProfile(), quiet], activeId: 'preset_quiet' },
      version: 1,
    });
    localStorage.setItem('undistracted_profiles', persisted);

    await useProfilesStore.persist.rehydrate();
    await mirrorsSettled();

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ um_profile_active_quiet: true }));
  });

  it('mirrors quiet=false to chrome.storage.local on rehydration for a non-quiet active profile', async () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });

    const persisted = JSON.stringify({
      state: { profiles: [createDefaultProfile()], activeId: DEFAULT_PROFILE_ID },
      version: 1,
    });
    localStorage.setItem('undistracted_profiles', persisted);

    await useProfilesStore.persist.rehydrate();
    await mirrorsSettled();

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ um_profile_active_quiet: false }));
  });

  it('mirrors quiet at once when the profile in use is edited, not for others', () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });
    useProfilesStore.setState({
      profiles: [createDefaultProfile(), createPresetProfile('work')],
      activeId: DEFAULT_PROFILE_ID,
    });

    useProfilesStore.getState().updateProfile('preset_work', { quiet: true });
    expect(set).not.toHaveBeenCalledWith(expect.objectContaining({ um_profile_active_quiet: true }));

    useProfilesStore.getState().updateProfile(DEFAULT_PROFILE_ID, { quiet: true });
    expect(set).toHaveBeenCalledWith({ um_profile_active_quiet: true });
  });
});

// ────────────────────────────────────────────────────────────────────────────
// getActiveProfileSync
// ────────────────────────────────────────────────────────────────────────────

describe('getActiveProfileSync', () => {
  it('returns Default when nothing is active', () => {
    const active = getActiveProfileSync();
    expect(active.id).toBe(DEFAULT_PROFILE_ID);
    expect(active.isDefault).toBe(true);
  });

  it('returns the active profile when one is set', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().setActiveId('preset_work');
    expect(getActiveProfileSync().id).toBe('preset_work');
  });

  it('falls back to Default when the persisted active id is unknown', () => {
    localStorage.setItem(
      'undistracted_profiles',
      JSON.stringify({ state: { profiles: [createDefaultProfile()], activeId: 'missing' }, version: 1 }),
    );
    expect(getActiveProfileSync().id).toBe(DEFAULT_PROFILE_ID);
  });
});
