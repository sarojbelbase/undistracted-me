/**
 * Unit tests for the P2-04 arrange-mode profile layout WRITE path.
 *
 * Covers:
 *   – `toProfileLayouts`: the grid → profile conversion and its round-trip
 *     through `resolveLayouts`.
 *   – `setProfileLayout`: replaces (never deep-merges) a profile's layout,
 *     skips the Default profile and unknown ids.
 *   – `applyLayoutToAllProfiles`: copies a layout to every non-Default profile.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { toProfileLayouts, resolveLayouts } from '../../../app/profiles/layoutOverlay.js';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore.js';
import { createDefaultProfile, DEFAULT_PROFILE_ID } from '../../../app/profiles/defaults.js';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const INSTANCES = [
  { id: 'clock', type: 'clock' },
  { id: 'weather', type: 'weather' },
  { id: 'notes', type: 'notes' },
  { id: 'stock', type: 'stock' },
];

const GLOBAL_LAYOUTS = {
  lg: [
    { i: 'clock', x: 0, y: 0, w: 12, h: 20 },
    { i: 'weather', x: 12, y: 0, w: 16, h: 20 },
    { i: 'notes', x: 28, y: 0, w: 20, h: 30 },
    { i: 'stock', x: 0, y: 20, w: 48, h: 12 },
  ],
  md: [
    { i: 'clock', x: 0, y: 0, w: 10, h: 20 },
    { i: 'weather', x: 10, y: 0, w: 14, h: 20 },
    { i: 'notes', x: 24, y: 0, w: 16, h: 30 },
    { i: 'stock', x: 0, y: 20, w: 40, h: 12 },
  ],
};

const resetStore = () => {
  localStorage.clear();
  useProfilesStore.setState({ profiles: [createDefaultProfile()], activeId: DEFAULT_PROFILE_ID });
};

beforeEach(() => resetStore());
afterEach(() => localStorage.clear());

// ═════════════════════════════════════════════════════════════════════════════
// toProfileLayouts (grid → profile conversion)
// ═════════════════════════════════════════════════════════════════════════════

describe('toProfileLayouts', () => {
  it('round-trips through resolveLayouts', () => {
    // Simulate the grid reporting a full layout after an arrange drag of `clock`.
    const newAllLayouts = {
      lg: GLOBAL_LAYOUTS.lg.map((l) => (l.i === 'clock' ? { ...l, x: 44, w: 4 } : l)),
      md: GLOBAL_LAYOUTS.md.map((l) => (l.i === 'clock' ? { ...l, x: 20, w: 4 } : l)),
    };

    const profileLayouts = toProfileLayouts(newAllLayouts);
    expect(profileLayouts).toEqual({
      clock: {
        lg: { x: 44, y: 0, w: 4, h: 20 },
        md: { x: 20, y: 0, w: 4, h: 20 },
      },
      weather: {
        lg: { x: 12, y: 0, w: 16, h: 20 },
        md: { x: 10, y: 0, w: 14, h: 20 },
      },
      notes: {
        lg: { x: 28, y: 0, w: 20, h: 30 },
        md: { x: 24, y: 0, w: 16, h: 30 },
      },
      stock: {
        lg: { x: 0, y: 20, w: 48, h: 12 },
        md: { x: 0, y: 20, w: 40, h: 12 },
      },
    });

    // Feeding the profile layout back through resolveLayouts returns the same
    // grid items, so arrange → persist → reload is lossless.
    const roundTripped = resolveLayouts(INSTANCES, GLOBAL_LAYOUTS, {
      visible: 'all',
      layouts: profileLayouts,
    });
    expect(roundTripped).toEqual(newAllLayouts);
  });

  it('skips invalid items, non-string ids and null entries', () => {
    const result = toProfileLayouts({
      lg: [
        { i: 'clock', x: 0, y: 0, w: 12, h: 20 },
        { i: 'bad', x: 0, y: 0, w: 0, h: 20 }, // w: 0 is invalid
        { i: 42, x: 0, y: 0, w: 4, h: 4 }, // non-string id
        null,
      ],
    });
    expect(result).toEqual({ clock: { lg: { x: 0, y: 0, w: 12, h: 20 } } });
  });

  it('returns an empty object for null/undefined input', () => {
    expect(toProfileLayouts(null)).toEqual({});
    expect(toProfileLayouts(undefined)).toEqual({});
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// setProfileLayout
// ═════════════════════════════════════════════════════════════════════════════

describe('setProfileLayout', () => {
  it('replaces a profile layout wholesale, dropping stale overrides', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().setProfileLayout('preset_work', {
      clock: { lg: { x: 0, y: 0, w: 12, h: 20 } },
      stale: { lg: { x: 0, y: 0, w: 8, h: 8 } },
    });
    // A second write without the stale id must drop it (REPLACE, not merge).
    useProfilesStore.getState().setProfileLayout('preset_work', {
      clock: { lg: { x: 40, y: 0, w: 8, h: 20 } },
    });
    const work = useProfilesStore.getState().profiles.find((p) => p.id === 'preset_work');
    expect(work.widgets.layouts).toEqual({ clock: { lg: { x: 40, y: 0, w: 8, h: 20 } } });
    expect(work.widgets.layouts.stale).toBeUndefined();
  });

  it('never writes to the Default profile', () => {
    useProfilesStore.getState().setProfileLayout(DEFAULT_PROFILE_ID, {
      clock: { lg: { x: 0, y: 0, w: 1, h: 1 } },
    });
    const def = useProfilesStore.getState().profiles.find((p) => p.id === DEFAULT_PROFILE_ID);
    expect(def.widgets.layouts).toEqual({});
  });

  it('is a no-op for an unknown id', () => {
    useProfilesStore.getState().setProfileLayout('ghost', {
      clock: { lg: { x: 0, y: 0, w: 1, h: 1 } },
    });
    expect(useProfilesStore.getState().profiles).toHaveLength(1);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// applyLayoutToAllProfiles
// ═════════════════════════════════════════════════════════════════════════════

describe('applyLayoutToAllProfiles', () => {
  it('copies a layout to every non-Default profile and skips Default', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().addProfile('study');
    const layout = { clock: { lg: { x: 44, y: 0, w: 4, h: 20 } } };
    useProfilesStore.getState().applyLayoutToAllProfiles(layout);

    const { profiles } = useProfilesStore.getState();
    const work = profiles.find((p) => p.id === 'preset_work');
    const study = profiles.find((p) => p.id === 'preset_study');
    const def = profiles.find((p) => p.id === DEFAULT_PROFILE_ID);

    expect(work.widgets.layouts).toEqual(layout);
    expect(study.widgets.layouts).toEqual(layout);
    expect(def.widgets.layouts).toEqual({});
  });

  it('preserves each profile visibility filter', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().updateProfile('preset_work', { widgets: { visible: ['clock'] } });
    useProfilesStore.getState().applyLayoutToAllProfiles({
      clock: { lg: { x: 1, y: 0, w: 1, h: 1 } },
    });
    const work = useProfilesStore.getState().profiles.find((p) => p.id === 'preset_work');
    expect(work.widgets.visible).toEqual(['clock']);
  });

  it('is a no-op for a non-object layout', () => {
    useProfilesStore.getState().addProfile('work');
    useProfilesStore.getState().applyLayoutToAllProfiles(null);
    const work = useProfilesStore.getState().profiles.find((p) => p.id === 'preset_work');
    expect(work.widgets.layouts).toEqual({});
  });
});
