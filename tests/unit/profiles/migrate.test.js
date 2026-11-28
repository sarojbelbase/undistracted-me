/**
 * Unit tests for the Profiles first-run migration.
 *
 * What can go wrong:
 *  – A fresh user gets zero or multiple profiles instead of exactly one Default.
 *  – The migration is not idempotent, so a re-run corrupts state.
 *  – An existing user's setup changes behaviour (Default must have no overrides).
 *  – Malformed persisted entries leak into state instead of being normalized away.
 */
import { describe, it, expect } from 'vitest';
import { migrateProfilesState } from '../../../app/profiles/migrate.js';
import { createDefaultProfile, DEFAULT_PROFILE_ID } from '../../../app/profiles/defaults.js';
import { resolveEffective } from '../../../app/profiles/resolve.js';

/** Canonical base settings matching today's focus behaviour. */
function makeBase(overrides = {}) {
  return {
    focusPanels: { pomodoro: true, event: true, occasion: true, stock: true, spotify: true },
    focusSearchBar: true,
    focusTasks: true,
    focusGreeting: true,
    focusWorldClocks: true,
    focusTop: { weatherIcon: true, weatherTemp: true, date: true, year: true, screenTime: true },
    lookAwayEnabled: false,
    lookAwayInterval: 20,
    quiet: false,
    ...overrides,
  };
}

describe('migrateProfilesState', () => {
  it('a fresh state migrates to exactly one Default with activeId default', () => {
    const { profiles, activeId } = migrateProfilesState(null);
    expect(profiles).toHaveLength(1);
    expect(profiles[0].id).toBe(DEFAULT_PROFILE_ID);
    expect(profiles[0].isDefault).toBe(true);
    expect(activeId).toBe(DEFAULT_PROFILE_ID);
  });

  it('a second run is idempotent', () => {
    const first = migrateProfilesState(null);
    const second = migrateProfilesState(first);
    expect(second).toEqual(first);
    expect(second.profiles).toHaveLength(1);
  });

  it('accepts a bare profiles array as input', () => {
    const { profiles, activeId } = migrateProfilesState([createDefaultProfile()]);
    expect(profiles).toHaveLength(1);
    expect(activeId).toBe(DEFAULT_PROFILE_ID);
  });

  it('an existing user with pre-existing settings sees no behavioural change', () => {
    const base = makeBase();
    const { profiles } = migrateProfilesState(null);
    expect(resolveEffective(base, profiles[0])).toEqual(base);
  });

  it('normalizes invalid entries and drops duplicates', () => {
    const raw = {
      profiles: [{ id: 'x', name: 'X' }, { id: 'x', name: 'Duplicate' }, 42, null, { id: '' }],
      activeId: 'x',
    };
    const { profiles, activeId } = migrateProfilesState(raw);
    // One Default plus one normalized 'x'; duplicates and garbage dropped.
    expect(profiles.filter((p) => p.id === 'x')).toHaveLength(1);
    expect(profiles.some((p) => p.id === DEFAULT_PROFILE_ID)).toBe(true);
    expect(activeId).toBe('x');
  });

  it('falls back to Default when the active id is unknown', () => {
    const raw = { profiles: [createDefaultProfile()], activeId: 'missing' };
    expect(migrateProfilesState(raw).activeId).toBe(DEFAULT_PROFILE_ID);
  });

  it('always guarantees exactly one Default even when input lacks one', () => {
    const raw = { profiles: [{ id: 'prof_a', name: 'A' }], activeId: 'prof_a' };
    const { profiles, activeId } = migrateProfilesState(raw);
    expect(profiles.filter((p) => p.id === DEFAULT_PROFILE_ID)).toHaveLength(1);
    expect(activeId).toBe('prof_a');
  });
});
