/**
 * Unit tests for the per-profile widget visibility bookkeeping (P2-05).
 *
 * Covers: `isInstanceVisibleIn` (the `'all'` vs array inclusion read),
 * `setInstanceShown` (materializing `'all'` into an explicit list when hiding,
 * add/remove on an array, reference-stable no-ops), and
 * `scopeInstanceToActiveProfile` (visible only in the active profile, including
 * hiding from Default). Pure module: no store, no DOM.
 */
import { describe, it, expect } from 'vitest';
import {
  isInstanceVisibleIn,
  setInstanceShown,
  scopeInstanceToActiveProfile,
} from '../../../app/profiles/widgetVisibility.js';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const ALL_IDS = ['clock', 'weather', 'notes', 'stock'];

const defaultProfile = { id: 'default', name: 'Default', isDefault: true, widgets: { visible: 'all', layouts: {} } };
const workProfile = { id: 'preset_work', name: 'Work', isDefault: false, widgets: { visible: 'all', layouts: {} } };
const studyProfile = { id: 'preset_study', name: 'Study', isDefault: false, widgets: { visible: 'all', layouts: {} } };

// ═════════════════════════════════════════════════════════════════════════════
// isInstanceVisibleIn
// ═════════════════════════════════════════════════════════════════════════════

describe('isInstanceVisibleIn', () => {
  it('is true when widgets is null/undefined (no override)', () => {
    expect(isInstanceVisibleIn('clock', null)).toBe(true);
    expect(isInstanceVisibleIn('clock', undefined)).toBe(true);
  });

  it("is true for visible: 'all'", () => {
    expect(isInstanceVisibleIn('clock', { visible: 'all', layouts: {} })).toBe(true);
  });

  it('is true when the id is listed, false otherwise', () => {
    const widgets = { visible: ['clock', 'notes'], layouts: {} };
    expect(isInstanceVisibleIn('clock', widgets)).toBe(true);
    expect(isInstanceVisibleIn('notes', widgets)).toBe(true);
    expect(isInstanceVisibleIn('weather', widgets)).toBe(false);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// setInstanceShown
// ═════════════════════════════════════════════════════════════════════════════

describe('setInstanceShown', () => {
  it("hiding while 'all' materializes the full list minus the hidden id", () => {
    const result = setInstanceShown({ visible: 'all', layouts: {} }, 'weather', ALL_IDS, false);
    expect(result.visible).toEqual(['clock', 'notes', 'stock']);
  });

  it('hiding an array removes the id', () => {
    const result = setInstanceShown({ visible: ['clock', 'weather'], layouts: {} }, 'weather', ALL_IDS, false);
    expect(result.visible).toEqual(['clock']);
  });

  it("hiding an array that lacks the id is a reference-stable no-op", () => {
    const widgets = { visible: ['clock'], layouts: {} };
    const result = setInstanceShown(widgets, 'weather', ALL_IDS, false);
    expect(result.visible).toBe(widgets.visible);
  });

  it("showing while 'all' stays 'all'", () => {
    const result = setInstanceShown({ visible: 'all', layouts: {} }, 'clock', ALL_IDS, true);
    expect(result.visible).toBe('all');
  });

  it('showing an array adds the id', () => {
    const result = setInstanceShown({ visible: ['clock'], layouts: {} }, 'weather', ALL_IDS, true);
    expect(result.visible).toEqual(['clock', 'weather']);
  });

  it('showing an array that already has the id is a reference-stable no-op', () => {
    const widgets = { visible: ['clock', 'weather'], layouts: {} };
    const result = setInstanceShown(widgets, 'weather', ALL_IDS, true);
    expect(result.visible).toBe(widgets.visible);
  });

  it('carries layouts through unchanged', () => {
    const layouts = { clock: { lg: { x: 0, y: 0, w: 8, h: 20 } } };
    const result = setInstanceShown({ visible: 'all', layouts }, 'weather', ALL_IDS, false);
    expect(result.layouts).toBe(layouts);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// scopeInstanceToActiveProfile
// ═════════════════════════════════════════════════════════════════════════════

describe('scopeInstanceToActiveProfile', () => {
  it('keeps the instance visible only in the active profile and hides it everywhere else', () => {
    const profiles = [defaultProfile, workProfile, studyProfile];
    const next = scopeInstanceToActiveProfile(profiles, 'weather', ALL_IDS, 'preset_work');

    // Active profile still shows everything (stays 'all').
    expect(next.find((p) => p.id === 'preset_work').widgets.visible).toBe('all');
    // Every other profile (including Default) materializes to hide the instance.
    expect(next.find((p) => p.id === 'default').widgets.visible).toEqual(['clock', 'notes', 'stock']);
    expect(next.find((p) => p.id === 'preset_study').widgets.visible).toEqual(['clock', 'notes', 'stock']);
  });

  it('adds the id to an active profile that has an explicit list', () => {
    const active = { ...workProfile, widgets: { visible: ['clock'], layouts: {} } };
    const next = scopeInstanceToActiveProfile([active, studyProfile], 'weather', ALL_IDS, 'preset_work');
    expect(next.find((p) => p.id === 'preset_work').widgets.visible).toEqual(['clock', 'weather']);
    expect(next.find((p) => p.id === 'preset_study').widgets.visible).toEqual(['clock', 'notes', 'stock']);
  });

  it('returns the same object reference for unchanged profiles', () => {
    const profiles = [defaultProfile, workProfile, studyProfile];
    const next = scopeInstanceToActiveProfile(profiles, 'weather', ALL_IDS, 'preset_work');

    expect(next[1]).toBe(workProfile); // active, unchanged ('all' stays 'all')
    expect(next[0]).not.toBe(defaultProfile); // hidden, materialized
    expect(next[2]).not.toBe(studyProfile); // hidden, materialized
  });

  it('is a no-op when the instance is already scoped to the active profile', () => {
    const active = { ...workProfile, widgets: { visible: ['clock', 'weather'], layouts: {} } };
    const other = { ...studyProfile, widgets: { visible: ['clock'], layouts: {} } };
    const next = scopeInstanceToActiveProfile([active, other], 'weather', ALL_IDS, 'preset_work');

    expect(next[0]).toBe(active); // weather already shown
    expect(next[1]).toBe(other); // weather already hidden
  });
});
