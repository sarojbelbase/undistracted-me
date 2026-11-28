/**
 * Unit tests for the pure Profiles resolver.
 *
 * Covers: per-preset overrides, inherit semantics, non-mutation of inputs, and
 * that a null profile or the Default profile resolves to the base settings.
 */
import { describe, it, expect } from 'vitest';
import { resolveEffective } from '../../../app/profiles/resolve.js';
import {
  createDefaultProfile,
  createPresetProfile,
  DEFAULT_PROFILE,
  PRESETS,
  PRESET_IDS,
} from '../../../app/profiles/defaults.js';
import {
  FOCUS_PANEL_KEYS,
  FOCUS_TOP_KEYS,
  normalizeProfile,
} from '../../../app/profiles/schema.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Canonical base settings matching today's focus behaviour (all fields concrete). */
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

/** Recursively freeze an object so the resolver cannot mutate it. */
function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj)) deepFreeze(value);
  }
  return obj;
}

// ═════════════════════════════════════════════════════════════════════════════
// Default / null resolves to base unchanged
// ═════════════════════════════════════════════════════════════════════════════

describe('resolveEffective: default and null profiles', () => {
  it('null profile resolves to the base settings unchanged', () => {
    const base = makeBase();
    expect(resolveEffective(base, null)).toEqual(base);
  });

  it('undefined profile resolves to the base settings unchanged', () => {
    const base = makeBase();
    expect(resolveEffective(base, undefined)).toEqual(base);
  });

  it('the Default profile resolves to the base settings unchanged', () => {
    const base = makeBase();
    expect(resolveEffective(base, DEFAULT_PROFILE)).toEqual(base);
  });

  it('a freshly created Default profile also resolves to base', () => {
    const base = makeBase();
    expect(resolveEffective(base, createDefaultProfile())).toEqual(base);
  });

  it('returns a fresh object, not the base reference', () => {
    const base = makeBase();
    const result = resolveEffective(base, null);
    expect(result).not.toBe(base);
    expect(result.focusPanels).not.toBe(base.focusPanels);
  });

  it('fills today-behaviour defaults when the base lacks the new fields', () => {
    // The store today only tracks panels, search bar, tasks and look away.
    const legacy = {
      focusPanels: { pomodoro: true, event: true, occasion: false, stock: true, spotify: true },
      focusSearchBar: true,
      focusTasks: false,
      lookAwayEnabled: true,
      lookAwayInterval: 45,
    };
    const result = resolveEffective(legacy, null);
    expect(result.focusPanels.occasion).toBe(false); // carried through from base
    expect(result.focusTasks).toBe(false);
    expect(result.lookAwayEnabled).toBe(true);
    expect(result.lookAwayInterval).toBe(45);
    expect(result.focusGreeting).toBe(true);
    expect(result.focusWorldClocks).toBe(true);
    expect(result.quiet).toBe(false);
    expect(result.focusTop).toEqual({ weatherIcon: true, weatherTemp: true, date: true, year: true, screenTime: true });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Preset overrides
// ═════════════════════════════════════════════════════════════════════════════

describe('resolveEffective: preset overrides', () => {
  it('Work blocks sites, enables pomodoro and tasks, hides greeting', () => {
    const profile = createPresetProfile('work');
    expect(profile.blocking.sites).toEqual(['youtube.com', 'reddit.com', 'x.com', 'facebook.com']);
    expect(profile.blocking.mode).toBe('while-active');

    const result = resolveEffective(makeBase(), profile);
    expect(result.focusPanels.pomodoro).toBe(true);
    expect(result.focusTasks).toBe(true);
    expect(result.focusGreeting).toBe(false);
  });

  it('Study keeps search bar and tasks, hides stock and spotify panels', () => {
    const result = resolveEffective(makeBase(), createPresetProfile('study'));
    expect(result.focusSearchBar).toBe(true);
    expect(result.focusTasks).toBe(true);
    expect(result.focusPanels.stock).toBe(false);
    expect(result.focusPanels.spotify).toBe(false);
    // Panels it does not mention inherit (event stays on from base).
    expect(result.focusPanels.event).toBe(true);
  });

  it('Personal turns every panel on and keeps greeting on', () => {
    // Base has stock off; Personal must force it back on.
    const base = makeBase({ focusPanels: { pomodoro: true, event: true, occasion: true, stock: false, spotify: true } });
    const result = resolveEffective(base, createPresetProfile('personal'));
    for (const key of FOCUS_PANEL_KEYS) expect(result.focusPanels[key]).toBe(true);
    expect(result.focusGreeting).toBe(true);
    expect(result.focusWorldClocks).toBe(true);
  });

  it('Research hides occasion, stock and spotify panels and world clocks', () => {
    const result = resolveEffective(makeBase(), createPresetProfile('research'));
    expect(result.focusPanels.occasion).toBe(false);
    expect(result.focusPanels.stock).toBe(false);
    expect(result.focusPanels.spotify).toBe(false);
    expect(result.focusWorldClocks).toBe(false);
    // pomodoro and event inherit from base (on).
    expect(result.focusPanels.pomodoro).toBe(true);
    expect(result.focusPanels.event).toBe(true);
  });

  it('Quiet turns quiet on, look away on, hides everything but clock and date', () => {
    const result = resolveEffective(makeBase(), createPresetProfile('quiet'));
    expect(result.quiet).toBe(true);
    expect(result.lookAwayEnabled).toBe(true);
    expect(result.lookAwayInterval).toBe(20);
    for (const key of FOCUS_PANEL_KEYS) expect(result.focusPanels[key]).toBe(false);
    expect(result.focusSearchBar).toBe(false);
    expect(result.focusTasks).toBe(false);
    expect(result.focusGreeting).toBe(false);
    expect(result.focusWorldClocks).toBe(false);
    expect(result.focusTop).toEqual({
      weatherIcon: false,
      weatherTemp: false,
      date: true,
      year: false,
      screenTime: false,
    });
  });

  it('every preset is a valid, normalized ProfileDef', () => {
    for (const key of PRESET_IDS) {
      const profile = createPresetProfile(key);
      expect(profile).not.toBeNull();
      expect(normalizeProfile(profile)).toEqual(profile); // already normalized
      expect(typeof profile.id).toBe('string');
      expect(profile.name.length).toBeGreaterThan(0);
    }
  });

  it('preset factories return distinct instances (never shared mutable objects)', () => {
    const a = createPresetProfile('work');
    const b = createPresetProfile('work');
    expect(a).not.toBe(b);
    expect(a.focus).not.toBe(b.focus);
    expect(a.focus.panels).not.toBe(b.focus.panels);
    // Mutating one never leaks into the other or the frozen PRESETS constant.
    a.focus.panels.pomodoro = false;
    expect(b.focus.panels.pomodoro).toBe(true);
    expect(PRESETS.work.focus.panels.pomodoro).toBe(true);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Inherit semantics
// ═════════════════════════════════════════════════════════════════════════════

describe('resolveEffective: inherit semantics', () => {
  it('an absent boolean toggle inherits the base value', () => {
    const base = makeBase({ focusTasks: false });
    const result = resolveEffective(base, { focus: {} });
    expect(result.focusTasks).toBe(false); // inherited, not defaulted to true
  });

  it('an explicit boolean toggle overrides the base value', () => {
    const base = makeBase({ focusTasks: false });
    const result = resolveEffective(base, { focus: { tasks: true } });
    expect(result.focusTasks).toBe(true);
  });

  it('focus.bg `{ inherit: true }` does not affect the resolved output', () => {
    const base = makeBase();
    const profile = { focus: { bg: { inherit: true } } };
    expect(resolveEffective(base, profile)).toEqual(base);
  });

  it('lookAway mode "inherit" falls back to the base setting', () => {
    const base = makeBase({ lookAwayEnabled: true, lookAwayInterval: 45 });
    const result = resolveEffective(base, { lookAway: { mode: 'inherit' } });
    expect(result.lookAwayEnabled).toBe(true);
    expect(result.lookAwayInterval).toBe(45);
  });

  it('lookAway mode "on" enables it and applies the profile interval', () => {
    const base = makeBase({ lookAwayEnabled: false, lookAwayInterval: 45 });
    const result = resolveEffective(base, { lookAway: { mode: 'on', interval: 10 } });
    expect(result.lookAwayEnabled).toBe(true);
    expect(result.lookAwayInterval).toBe(10);
  });

  it('lookAway mode "off" disables it even when base had it enabled', () => {
    const base = makeBase({ lookAwayEnabled: true });
    const result = resolveEffective(base, { lookAway: { mode: 'off' } });
    expect(result.lookAwayEnabled).toBe(false);
  });

  it('an invalid lookAway interval falls back to the base interval', () => {
    const base = makeBase({ lookAwayInterval: 30 });
    const result = resolveEffective(base, { lookAway: { mode: 'on', interval: 0 } });
    expect(result.lookAwayEnabled).toBe(true);
    expect(result.lookAwayInterval).toBe(30);
  });

  it('quiet is inherited when absent and overridden when explicit', () => {
    const base = makeBase({ quiet: false });
    expect(resolveEffective(base, {}).quiet).toBe(false);
    expect(resolveEffective(base, { quiet: true }).quiet).toBe(true);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Non-mutation
// ═════════════════════════════════════════════════════════════════════════════

describe('resolveEffective: never mutates inputs', () => {
  it('leaves deep-frozen base and profile untouched', () => {
    const base = deepFreeze(makeBase());
    const profile = deepFreeze(createPresetProfile('quiet'));
    const baseSnapshot = JSON.stringify(base);
    const profileSnapshot = JSON.stringify(profile);

    const result = resolveEffective(base, profile);

    expect(JSON.stringify(base)).toBe(baseSnapshot);
    expect(JSON.stringify(profile)).toBe(profileSnapshot);
    // And the result is a brand new object graph.
    expect(result).not.toBe(base);
    expect(result.focusPanels).not.toBe(base.focusPanels);
    expect(result.focusTop).not.toBe(base.focusTop);
  });

  it('does not mutate a frozen input when the profile overrides everything', () => {
    const base = deepFreeze(makeBase());
    const profile = deepFreeze(createPresetProfile('quiet'));
    expect(() => resolveEffective(base, profile)).not.toThrow();
    expect(base.focusSearchBar).toBe(true);
    expect(base.quiet).toBe(false);
  });
});
