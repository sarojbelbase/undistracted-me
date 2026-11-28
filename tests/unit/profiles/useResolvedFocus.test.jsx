/**
 * Tests for app/hooks/useResolvedFocus.js.
 *
 * The hook layers the active profile's focus/look-away/quiet overlay over the
 * base settings (P1-06). Here we mock the profiles store so `useActiveProfile`
 * returns a chosen preset, and seed the real settings store with a known base,
 * then assert the resolved values per preset and that the base settings are
 * never mutated by a round trip.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, render } from '@testing-library/react';
import { useResolvedFocus } from '../../../app/hooks/useResolvedFocus.js';
import { useSettingsStore } from '../../../app/store/index.js';
import { useLookAwayScheduler } from '../../../app/components/LookAway/hooks.js';
import { createPresetProfile, createDefaultProfile, DEFAULT_PROFILE_ID } from '../../../app/profiles/defaults.js';

// ─── Mock the profiles store so `useActiveProfile` returns a chosen profile ──
// `vi.hoisted` runs before imports, so it cannot reference the imported
// factories; seed the profiles inside `beforeEach` instead.
const mocks = vi.hoisted(() => ({
  state: {
    profiles: [],
    activeId: 'default',
  },
}));

vi.mock('../../../app/profiles/useProfilesStore', () => ({
  useProfilesStore: (selector) => selector(mocks.state),
}));

// ─── Base settings seed ───────────────────────────────────────────────────────

const BASE_PANELS = { pomodoro: true, event: true, occasion: true, stock: true, spotify: true };

/** Seed the real settings store with a known, deterministic base. */
function seedBase(overrides = {}) {
  useSettingsStore.setState({
    focusPanels: { ...BASE_PANELS },
    focusSearchBar: true,
    focusTasks: true,
    lookAwayEnabled: false,
    lookAwayInterval: 20,
    ...overrides,
  });
}

/** Point the mock store at a single preset (plus Default for fallback). */
function activatePreset(key) {
  mocks.state.profiles = [createDefaultProfile(), createPresetProfile(key)];
  mocks.state.activeId = `preset_${key}`;
}

function activateDefault() {
  mocks.state.profiles = [createDefaultProfile()];
  mocks.state.activeId = DEFAULT_PROFILE_ID;
}

beforeEach(() => {
  activateDefault();
  seedBase();
});

afterEach(() => {
  localStorage.clear();
});

// ═════════════════════════════════════════════════════════════════════════════
// Default / no-override = base settings unchanged
// ═════════════════════════════════════════════════════════════════════════════

describe('useResolvedFocus: Default profile (no overrides)', () => {
  it('resolves to the base settings for every focus key', () => {
    const { result } = renderHook(() => useResolvedFocus());

    expect(result.current).toEqual({
      focusPanels: { ...BASE_PANELS },
      focusSearchBar: true,
      focusTasks: true,
      focusGreeting: true,
      focusWorldClocks: true,
      focusTop: { weatherIcon: true, weatherTemp: true, date: true, year: true, screenTime: true },
      lookAwayEnabled: false,
      lookAwayInterval: 20,
      quiet: false,
    });
  });

  it('returns a fresh object, not the base settings themselves', () => {
    const { result } = renderHook(() => useResolvedFocus());
    const base = useSettingsStore.getState();

    expect(result.current).not.toBe(base);
    expect(result.current.focusPanels).not.toBe(base.focusPanels);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Per-preset resolved values
// ═════════════════════════════════════════════════════════════════════════════

describe('useResolvedFocus: preset overlays', () => {
  it('Work: pomodoro + tasks on, greeting off, everything else inherits', () => {
    activatePreset('work');
    const { result } = renderHook(() => useResolvedFocus());

    expect(result.current.focusPanels).toEqual({ ...BASE_PANELS, pomodoro: true });
    expect(result.current.focusTasks).toBe(true);
    expect(result.current.focusGreeting).toBe(false);
    expect(result.current.focusSearchBar).toBe(true);
    expect(result.current.focusWorldClocks).toBe(true);
    expect(result.current.quiet).toBe(false);
  });

  it('Study: stock + spotify panels off, search bar + tasks on', () => {
    activatePreset('study');
    const { result } = renderHook(() => useResolvedFocus());

    expect(result.current.focusPanels).toEqual({
      pomodoro: true,
      event: true,
      occasion: true,
      stock: false,
      spotify: false,
    });
    expect(result.current.focusSearchBar).toBe(true);
    expect(result.current.focusTasks).toBe(true);
    expect(result.current.focusGreeting).toBe(true);
  });

  it('Personal: all panels on, greeting on', () => {
    activatePreset('personal');
    const { result } = renderHook(() => useResolvedFocus());

    expect(result.current.focusPanels).toEqual({ ...BASE_PANELS });
    expect(result.current.focusGreeting).toBe(true);
    expect(result.current.focusWorldClocks).toBe(true);
  });

  it('Research: occasion/stock/spotify panels off, world clocks off', () => {
    activatePreset('research');
    const { result } = renderHook(() => useResolvedFocus());

    expect(result.current.focusPanels).toEqual({
      pomodoro: true,
      event: true,
      occasion: false,
      stock: false,
      spotify: false,
    });
    expect(result.current.focusWorldClocks).toBe(false);
    expect(result.current.focusGreeting).toBe(true);
    expect(result.current.focusSearchBar).toBe(true);
  });

  it('Quiet: everything hidden except the date, look away on, quiet on', () => {
    activatePreset('quiet');
    const { result } = renderHook(() => useResolvedFocus());

    expect(result.current.focusPanels).toEqual({
      pomodoro: false,
      event: false,
      occasion: false,
      stock: false,
      spotify: false,
    });
    expect(result.current.focusSearchBar).toBe(false);
    expect(result.current.focusTasks).toBe(false);
    expect(result.current.focusGreeting).toBe(false);
    expect(result.current.focusWorldClocks).toBe(false);
    expect(result.current.focusTop).toEqual({
      weatherIcon: false,
      weatherTemp: false,
      date: true,
      year: false,
      screenTime: false,
    });
    expect(result.current.lookAwayEnabled).toBe(true);
    expect(result.current.lookAwayInterval).toBe(20);
    expect(result.current.quiet).toBe(true);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Base settings unchanged after a round trip
// ═════════════════════════════════════════════════════════════════════════════

describe('useResolvedFocus: base settings never mutated', () => {
  it('leaves the settings store untouched after resolving a preset with overrides', () => {
    seedBase();
    const before = useSettingsStore.getState();
    const beforePanels = JSON.stringify(before.focusPanels);

    activatePreset('quiet'); // maximal overrides
    renderHook(() => useResolvedFocus());

    const after = useSettingsStore.getState();
    expect(after.focusPanels).toEqual(JSON.parse(beforePanels));
    expect(after.focusSearchBar).toBe(before.focusSearchBar);
    expect(after.focusTasks).toBe(before.focusTasks);
    expect(after.lookAwayEnabled).toBe(before.lookAwayEnabled);
    expect(after.lookAwayInterval).toBe(before.lookAwayInterval);
  });

  it('does not write focusGreeting/focusWorldClocks/focusTop/quiet into the store', () => {
    activatePreset('research');
    renderHook(() => useResolvedFocus());

    const state = useSettingsStore.getState();
    expect(state.focusGreeting).toBeUndefined();
    expect(state.focusWorldClocks).toBeUndefined();
    expect(state.focusTop).toBeUndefined();
    expect(state.quiet).toBeUndefined();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Quiet suppresses LookAway
// ═════════════════════════════════════════════════════════════════════════════

describe('useResolvedFocus: quiet suppresses LookAway', () => {
  // A probe that mirrors App.jsx's scheduler wiring: `enabled: lookAwayEnabled && !quiet`.
  const LookAwayProbe = () => {
    const { lookAwayEnabled, lookAwayInterval, quiet } = useResolvedFocus();
    useLookAwayScheduler({
      enabled: lookAwayEnabled && !quiet,
      intervalMins: lookAwayInterval,
      notify: true,
      onTrigger: () => {},
    });
    return null;
  };

  const buildChrome = () => ({
    runtime: { id: 'test-extension-id', sendMessage: vi.fn().mockResolvedValue(undefined) },
    storage: {
      local: { get: vi.fn((_, cb) => cb({})), set: vi.fn(), remove: vi.fn() },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });

  beforeEach(() => {
    // Set a safe default so the LookAway hook's effect cleanup (which references
    // `chrome.storage.onChanged.removeListener` directly) doesn't throw when RTL
    // unmounts the probe after our own afterEach runs.
    global.chrome = buildChrome();
  });

  afterAll(() => {
    delete global.chrome;
  });

  it('disables the LookAway scheduler when the quiet preset is active', () => {
    activatePreset('quiet'); // lookAway mode 'on' (enabled true) but quiet true
    const mock = buildChrome();
    global.chrome = mock;

    render(<LookAwayProbe />);

    // The scheduler must be told to disable, even though look-away resolved to on.
    expect(mock.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'LOOKAWAY_SYNC',
      enabled: false,
      intervalMins: 20,
      notify: true,
    });
  });

  it('keeps the LookAway scheduler enabled for a non-quiet profile with look-away on', () => {
    seedBase({ lookAwayEnabled: true, lookAwayInterval: 20 });
    activateDefault();
    const mock = buildChrome();
    global.chrome = mock;

    render(<LookAwayProbe />);

    expect(mock.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'LOOKAWAY_SYNC',
      enabled: true,
      intervalMins: 20,
      notify: true,
    });
  });
});
