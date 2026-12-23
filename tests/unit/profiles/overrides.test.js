/**
 * Unit tests for profile override detection (P2-06).
 *
 * Covers: the Default profile (no overrides) and every override source
 * (widgets, focus panels/top/toggles/background, look away, quiet, blocking).
 */
import { describe, it, expect } from 'vitest';
import {
  createDefaultProfile,
  createPresetProfile,
} from '../../../app/profiles/defaults';
import { hasProfileOverrides } from '../../../app/profiles/overrides';

/** A fresh Default profile with `focus` overridden to the given patch. */
function withFocus(patch) {
  const base = createDefaultProfile();
  return { ...base, focus: { ...base.focus, ...patch } };
}

describe('hasProfileOverrides', () => {
  it('is false for the Default profile (no overrides)', () => {
    expect(hasProfileOverrides(createDefaultProfile())).toBe(false);
  });

  it('is false for null, undefined and non-objects', () => {
    expect(hasProfileOverrides(null)).toBe(false);
    expect(hasProfileOverrides(undefined)).toBe(false);
    expect(hasProfileOverrides('nope')).toBe(false);
  });

  it('is true when the profile overrides widget visibility', () => {
    const profile = {
      ...createDefaultProfile(),
      widgets: { visible: ['clock'], layouts: {} },
    };
    expect(hasProfileOverrides(profile)).toBe(true);
  });

  it('is true when the profile overrides widget layouts', () => {
    const profile = {
      ...createDefaultProfile(),
      widgets: {
        visible: 'all',
        layouts: { clock: { lg: { x: 0, y: 0, w: 4, h: 8 } } },
      },
    };
    expect(hasProfileOverrides(profile)).toBe(true);
  });

  it('is true when a focus panel is toggled', () => {
    expect(hasProfileOverrides(withFocus({ panels: { pomodoro: true } }))).toBe(true);
    expect(hasProfileOverrides(withFocus({ panels: { stock: false } }))).toBe(true);
  });

  it('is true when a focus top item is toggled', () => {
    expect(hasProfileOverrides(withFocus({ top: { date: false } }))).toBe(true);
    expect(hasProfileOverrides(withFocus({ top: { screenTime: true } }))).toBe(true);
  });

  it('is true when searchBar/tasks/greeting/worldClocks is toggled', () => {
    for (const key of ['searchBar', 'tasks', 'greeting', 'worldClocks']) {
      expect(hasProfileOverrides(withFocus({ [key]: true })), key).toBe(true);
    }
  });

  it('ignores a stored focus background: nothing sets or draws it', () => {
    expect(hasProfileOverrides(withFocus({ bg: { inherit: false, url: 'x' } }))).toBe(false);
  });

  it('is true when look-away is overridden', () => {
    expect(
      hasProfileOverrides({ ...createDefaultProfile(), lookAway: { mode: 'on', interval: 20 } }),
    ).toBe(true);
    expect(
      hasProfileOverrides({ ...createDefaultProfile(), lookAway: { mode: 'off' } }),
    ).toBe(true);
  });

  it('is true when quiet is a boolean', () => {
    expect(hasProfileOverrides({ ...createDefaultProfile(), quiet: true })).toBe(true);
    expect(hasProfileOverrides({ ...createDefaultProfile(), quiet: false })).toBe(true);
  });

  it('is true when blocking has sites or a non-default mode', () => {
    expect(
      hasProfileOverrides({
        ...createDefaultProfile(),
        blocking: { sites: ['youtube.com'], mode: 'while-active' },
      }),
    ).toBe(true);
    expect(
      hasProfileOverrides({
        ...createDefaultProfile(),
        blocking: { sites: [], mode: 'until-schedule-ends' },
      }),
    ).toBe(true);
  });

  it('is true for a preset profile (which carries overrides)', () => {
    expect(hasProfileOverrides(createPresetProfile('work'))).toBe(true);
  });
});
