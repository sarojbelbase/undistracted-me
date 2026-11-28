/**
 * Unit tests for the pure Profiles layout overlay (P1-05).
 *
 * Covers: hidden/shown instances, per-breakpoint geometry overlay, `visible:
 * 'all'`, unknown instance ids, the Default (no overrides) fall-through to the
 * global layout, and non-mutation of inputs.
 */
import { describe, it, expect } from 'vitest';
import {
  hasWidgetOverrides,
  resolveVisible,
  resolveLayouts,
} from '../../../app/profiles/layoutOverlay.js';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

/** Shared instance list in store order (ids + types are the only fields used). */
const INSTANCES = [
  { id: 'clock', type: 'clock' },
  { id: 'weather', type: 'weather' },
  { id: 'notes', type: 'notes' },
  { id: 'stock', type: 'stock' },
];

/** A global layout in react-grid-layout `allLayouts` shape. */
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

/** Recursively freeze an object so the overlay cannot mutate it. */
function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj)) deepFreeze(value);
  }
  return obj;
}

// ═════════════════════════════════════════════════════════════════════════════
// resolveVisible
// ═════════════════════════════════════════════════════════════════════════════

describe('resolveVisible', () => {
  it('returns every instance in store order when there is no profile', () => {
    expect(resolveVisible(INSTANCES, null)).toEqual(INSTANCES);
    expect(resolveVisible(INSTANCES, undefined)).toEqual(INSTANCES);
  });

  it("returns every instance for visible: 'all'", () => {
    expect(resolveVisible(INSTANCES, { visible: 'all', layouts: {} })).toEqual(INSTANCES);
  });

  it('returns every instance when visible is absent', () => {
    expect(resolveVisible(INSTANCES, { layouts: {} })).toEqual(INSTANCES);
  });

  it('filters to the listed ids, preserving store order', () => {
    expect(resolveVisible(INSTANCES, { visible: ['stock', 'clock'] })).toEqual([
      { id: 'clock', type: 'clock' },
      { id: 'stock', type: 'stock' },
    ]);
  });

  it('ignores ids in visible that match no instance', () => {
    const result = resolveVisible(INSTANCES, { visible: ['clock', 'ghost', 'notes'] });
    expect(result).toEqual([
      { id: 'clock', type: 'clock' },
      { id: 'notes', type: 'notes' },
    ]);
  });

  it('an empty visible array hides every instance', () => {
    expect(resolveVisible(INSTANCES, { visible: [] })).toEqual([]);
  });

  it('returns a new array and never mutates the input list', () => {
    const frozen = deepFreeze(INSTANCES);
    const result = resolveVisible(frozen, { visible: ['clock'] });
    expect(result).not.toBe(frozen);
    expect(frozen.length).toBe(4);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// hasWidgetOverrides
// ═════════════════════════════════════════════════════════════════════════════

describe('hasWidgetOverrides', () => {
  it('is false for a null/undefined widgets object', () => {
    expect(hasWidgetOverrides(null)).toBe(false);
    expect(hasWidgetOverrides(undefined)).toBe(false);
  });

  it("is false for visible 'all' with no layouts", () => {
    expect(hasWidgetOverrides({ visible: 'all', layouts: {} })).toBe(false);
  });

  it('is true for an explicit visible array (even empty)', () => {
    expect(hasWidgetOverrides({ visible: ['clock'] })).toBe(true);
    expect(hasWidgetOverrides({ visible: [] })).toBe(true);
  });

  it('is true for a non-empty layouts object', () => {
    expect(hasWidgetOverrides({ visible: 'all', layouts: { clock: {} } })).toBe(true);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// resolveLayouts
// ═════════════════════════════════════════════════════════════════════════════

describe('resolveLayouts', () => {
  it('returns the global layout untouched for the Default profile (no overrides)', () => {
    const global = GLOBAL_LAYOUTS;
    expect(resolveLayouts(INSTANCES, global, { visible: 'all', layouts: {} })).toBe(global);
    expect(resolveLayouts(INSTANCES, global, null)).toBe(global);
    expect(resolveLayouts(INSTANCES, global, undefined)).toBe(global);
  });

  it('drops hidden instances from every breakpoint', () => {
    const profileWidgets = { visible: ['clock', 'weather'], layouts: {} };
    const result = resolveLayouts(INSTANCES, GLOBAL_LAYOUTS, profileWidgets);

    expect(result.lg.map((l) => l.i)).toEqual(['clock', 'weather']);
    expect(result.md.map((l) => l.i)).toEqual(['clock', 'weather']);
    // The hidden instances' geometry is gone, not just re-positioned.
    expect(result.lg.some((l) => l.i === 'notes')).toBe(false);
    expect(result.lg.some((l) => l.i === 'stock')).toBe(false);
  });

  it('overlays profile geometry for a single instance at one breakpoint', () => {
    const profileWidgets = {
      visible: 'all',
      layouts: { clock: { lg: { x: 40, y: 0, w: 8, h: 20 } } },
    };
    const result = resolveLayouts(INSTANCES, GLOBAL_LAYOUTS, profileWidgets);

    expect(result.lg.find((l) => l.i === 'clock')).toEqual({
      i: 'clock',
      x: 40,
      y: 0,
      w: 8,
      h: 20,
    });
    // Other instances keep their global geometry at lg.
    expect(result.lg.find((l) => l.i === 'weather')).toEqual(
      GLOBAL_LAYOUTS.lg.find((l) => l.i === 'weather'),
    );
    // The overlay is per-breakpoint: md is untouched for the overlaid instance.
    expect(result.md.find((l) => l.i === 'clock')).toEqual(
      GLOBAL_LAYOUTS.md.find((l) => l.i === 'clock'),
    );
  });

  it('emits a breakpoint that only exists in the profile overlay', () => {
    const profileWidgets = {
      visible: 'all',
      layouts: { notes: { xxs: { x: 0, y: 0, w: 8, h: 30 } } },
    };
    const result = resolveLayouts(INSTANCES, { lg: GLOBAL_LAYOUTS.lg }, profileWidgets);

    expect(result.xxs).toEqual([{ i: 'notes', x: 0, y: 0, w: 8, h: 30 }]);
    // Other visible instances have no xxs geometry, so they are omitted and the
    // grid falls back to config defaults.
    expect(result.xxs.map((l) => l.i)).toEqual(['notes']);
  });

  it('ignores invalid profile geometry and falls back to the global item', () => {
    const profileWidgets = {
      visible: 'all',
      layouts: { clock: { lg: { x: 1, y: 0, w: 0, h: 20 } } }, // w: 0 is invalid
    };
    const result = resolveLayouts(INSTANCES, GLOBAL_LAYOUTS, profileWidgets);
    expect(result.lg.find((l) => l.i === 'clock')).toEqual(
      GLOBAL_LAYOUTS.lg.find((l) => l.i === 'clock'),
    );
  });

  it('ignores profile geometry for an instance id that no longer exists', () => {
    const profileWidgets = {
      visible: 'all',
      layouts: { ghost: { lg: { x: 0, y: 0, w: 8, h: 8 } } },
    };
    const result = resolveLayouts(INSTANCES, GLOBAL_LAYOUTS, profileWidgets);
    // No ghost item is produced.
    expect(result.lg.some((l) => l.i === 'ghost')).toBe(false);
    expect(result.lg).toEqual(GLOBAL_LAYOUTS.lg);
  });

  it('positions return exactly after switching back to the Default profile', () => {
    const global = GLOBAL_LAYOUTS;
    const profileWidgets = {
      visible: ['clock', 'weather'],
      layouts: { clock: { lg: { x: 44, y: 0, w: 4, h: 20 } } },
    };

    const overlaid = resolveLayouts(INSTANCES, global, profileWidgets);
    // The overlay must not mutate the shared global layout.
    expect(global.lg.find((l) => l.i === 'clock')).toEqual({
      i: 'clock',
      x: 0,
      y: 0,
      w: 12,
      h: 20,
    });

    // Switching back (Default) yields the untouched global layout.
    const restored = resolveLayouts(INSTANCES, global, { visible: 'all', layouts: {} });
    expect(restored).toBe(global);
    expect(restored).toEqual(GLOBAL_LAYOUTS);
    expect(overlaid.lg.find((l) => l.i === 'clock').x).toBe(44);
  });

  it('never mutates deep-frozen inputs', () => {
    const instances = deepFreeze(INSTANCES.map((i) => ({ ...i })));
    const global = deepFreeze(
      Object.fromEntries(Object.entries(GLOBAL_LAYOUTS).map(([bp, arr]) => [bp, arr.map((l) => ({ ...l }))])),
    );
    const profileWidgets = deepFreeze({
      visible: ['clock', 'weather'],
      layouts: { clock: { lg: { x: 40, y: 0, w: 8, h: 20 } } },
    });

    expect(() => resolveLayouts(instances, global, profileWidgets)).not.toThrow();
    expect(global.lg.find((l) => l.i === 'clock').x).toBe(0);
    expect(instances.length).toBe(4);
  });
});
