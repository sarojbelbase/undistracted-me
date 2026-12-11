/**
 * Tests for app/widgets/freeLayout.js: the "canvas mode" placement engine.
 *
 * Contract under test:
 *   - the output never has two items sharing a cell, in bounds, for any input
 *   - items that collide with nothing never move (no gravity)
 *   - resolving is idempotent (a resolved layout resolves to itself), which is
 *     what keeps WidgetGrid -> react-grid-layout -> onLayoutChange from looping
 *   - the item being dragged yields; its neighbours stay put
 *   - `y: Infinity` is first-fit, on screen when there is room
 *   - every widget's config.js defaults resolve cleanly at every breakpoint
 *   - against the REAL react-grid-layout drag pipeline (moveElement with
 *     allowOverlap, then our compactor) the landing spot is always free
 */

import { describe, it, expect } from 'vitest';
import { moveElement, cloneLayout } from 'react-grid-layout/core';
import {
  resolveFreeLayout,
  createFreeCompactor,
  hasOverlap,
  overlaps,
} from '../../../app/widgets/freeLayout.js';
import { WIDGET_REGISTRY } from '../../../app/widgets/index.js';

const COLS = { lg: 48, md: 40, sm: 24, xs: 16, xxs: 8 };

const item = (i, x, y, w, h, extra = {}) => ({ i, x, y, w, h, ...extra });
const byId = (layout, id) => layout.find((l) => l.i === id);
const inBounds = (layout, cols) =>
  layout.every((l) => l.x >= 0 && l.y >= 0 && l.x + l.w <= cols && l.w >= 1 && l.h >= 1);

// Small deterministic PRNG so failures are reproducible.
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('resolveFreeLayout: basics', () => {
  it('returns the same reference when nothing collides', () => {
    const layout = [item('a', 0, 0, 8, 8), item('b', 20, 30, 8, 8)];
    expect(resolveFreeLayout(layout, 48)).toBe(layout);
  });

  it('does not apply gravity: a floating widget stays where it is', () => {
    const layout = [item('a', 5, 28, 8, 8)];
    const out = resolveFreeLayout(layout, 48);
    expect(byId(out, 'a')).toMatchObject({ x: 5, y: 28 });
  });

  it('moves only the later widget when two overlap, to the nearest free spot', () => {
    const layout = [item('a', 0, 0, 8, 8), item('b', 4, 0, 8, 8)];
    const out = resolveFreeLayout(layout, 48);
    expect(byId(out, 'a')).toMatchObject({ x: 0, y: 0 });
    expect(hasOverlap(out)).toBe(false);
    // nearest free is flush right of `a` (4 columns away), not below it
    expect(byId(out, 'b')).toMatchObject({ x: 8, y: 0 });
  });

  it('keeps input order and extra fields', () => {
    const layout = [item('b', 0, 0, 8, 8, { static: false }), item('a', 0, 0, 8, 8)];
    const out = resolveFreeLayout(layout, 48);
    expect(out.map((l) => l.i)).toEqual(['b', 'a']);
    expect(out[0].static).toBe(false);
  });

  it('clamps width and x into the grid', () => {
    const out = resolveFreeLayout([item('a', 14, 0, 20, 4)], 16);
    expect(out[0]).toMatchObject({ x: 0, w: 16 });
    expect(inBounds(out, 16)).toBe(true);
  });

  it('tolerates empty and non-array input', () => {
    expect(resolveFreeLayout([], 48)).toEqual([]);
    expect(resolveFreeLayout(undefined, 48)).toBeUndefined();
  });
});

describe('resolveFreeLayout: auto placement (y = Infinity)', () => {
  it('drops a new widget into the first free slot, top-left first', () => {
    const layout = [item('a', 0, 0, 8, 8), item('new', 0, Infinity, 8, 8)];
    const out = resolveFreeLayout(layout, 48);
    expect(byId(out, 'new')).toMatchObject({ x: 8, y: 0 });
  });

  it('prefers a hole in the visible area over the bottom', () => {
    // a wide widget with a gap to its right; a small new widget fits the gap
    const layout = [item('a', 0, 0, 30, 20), item('new', 0, Infinity, 10, 8)];
    const out = resolveFreeLayout(layout, 48);
    expect(byId(out, 'new').y).toBe(0);
  });

  it('falls below existing widgets when the canvas is full', () => {
    const layout = [item('a', 0, 0, 48, 10), item('new', 0, Infinity, 8, 8)];
    const out = resolveFreeLayout(layout, 48);
    expect(byId(out, 'new')).toMatchObject({ x: 0, y: 10 });
  });
});

describe('resolveFreeLayout: dragging', () => {
  it('the dragged (moved) item yields; neighbours do not move', () => {
    const layout = [
      item('a', 0, 0, 8, 8),
      item('b', 20, 0, 8, 8),
      item('drag', 2, 2, 8, 8, { moved: true }), // dropped on top of `a`
    ];
    const out = resolveFreeLayout(layout, 48);
    expect(byId(out, 'a')).toMatchObject({ x: 0, y: 0 });
    expect(byId(out, 'b')).toMatchObject({ x: 20, y: 0 });
    expect(hasOverlap(out)).toBe(false);
    expect(byId(out, 'drag').moved).toBe(false);
  });

  it('prefers on-screen slots when maxRows is known', () => {
    // wanted spot is boxed in; a slot below would be nearer than the one to the
    // right, but it is off screen, so the on-screen slot must win
    const layout = [
      item('top', 0, 0, 48, 6),
      item('left', 0, 6, 10, 20),
      item('drag', 0, 6, 10, 20, { moved: true }),
    ];
    const out = resolveFreeLayout(layout, 48, { maxRows: 26 });
    const d = byId(out, 'drag');
    expect(d.y + d.h).toBeLessThanOrEqual(26);
    expect(hasOverlap(out)).toBe(false);
  });

  it('simulates the REAL react-grid-layout drag pipeline: ghost always lands free', () => {
    const compactor = createFreeCompactor();
    const rand = mulberry32(7);
    let layout = resolveFreeLayout(
      [
        item('a', 0, 0, 8, 8),
        item('b', 10, 0, 12, 8),
        item('c', 0, 10, 8, 10),
        item('d', 24, 4, 10, 12),
        item('e', 36, 0, 8, 8),
      ],
      48,
    );
    for (let step = 0; step < 300; step++) {
      const target = layout[Math.floor(rand() * layout.length)];
      const x = Math.floor(rand() * (48 - target.w));
      const y = Math.floor(rand() * 30);
      // exactly what GridLayout.onDrag does with allowOverlap: true
      const working = cloneLayout(layout);
      const l = working.find((w) => w.i === target.i);
      const moved = moveElement(working, l, x, y, true, false, null, 48, true);
      layout = compactor.compact(moved, 48);
      expect(hasOverlap(layout)).toBe(false);
      expect(inBounds(layout, 48)).toBe(true);
    }
  });
});

describe('resolveFreeLayout: invariants over random input', () => {
  it('never overlaps, stays in bounds, and is idempotent', () => {
    const rand = mulberry32(2026);
    for (let round = 0; round < 200; round++) {
      const cols = [48, 40, 24, 16, 8][Math.floor(rand() * 5)];
      const n = 1 + Math.floor(rand() * 24);
      const layout = Array.from({ length: n }, (_, k) =>
        item(
          `w${k}`,
          Math.floor(rand() * cols),
          rand() < 0.15 ? Infinity : Math.floor(rand() * 40),
          1 + Math.floor(rand() * Math.min(cols, 16)),
          1 + Math.floor(rand() * 14),
          rand() < 0.1 ? { moved: true } : {},
        ),
      );
      const once = resolveFreeLayout(layout, cols, { maxRows: 36 });
      expect(hasOverlap(once)).toBe(false);
      expect(inBounds(once, cols)).toBe(true);
      const twice = resolveFreeLayout(once, cols, { maxRows: 36 });
      expect(twice).toBe(once); // idempotent: same reference, nothing moved
    }
  });

  it('keeps every non-colliding widget exactly where it was', () => {
    const rand = mulberry32(99);
    for (let round = 0; round < 100; round++) {
      const layout = Array.from({ length: 12 }, (_, k) =>
        item(`w${k}`, Math.floor(rand() * 40), Math.floor(rand() * 30), 1 + Math.floor(rand() * 8), 1 + Math.floor(rand() * 8)),
      );
      const out = resolveFreeLayout(layout, 48);
      const collided = new Set();
      layout.forEach((a, ai) =>
        layout.forEach((b, bi) => {
          if (ai !== bi && overlaps(a, b)) collided.add(a.i);
        }),
      );
      layout.forEach((l, idx) => {
        if (!collided.has(l.i)) expect(out[idx]).toMatchObject({ x: l.x, y: l.y });
      });
    }
  });
});

describe('config.js defaults', () => {
  const enabled = WIDGET_REGISTRY.filter((w) => w.enabled !== false);

  it.each(Object.keys(COLS))('every default resolves collision-free at %s', (bp) => {
    const cols = COLS[bp];
    const layout = enabled.map((c) => {
      const p = bp === 'lg' ? c : c.breakpoints?.[bp] ?? {};
      return item(c.type, p.x ?? c.x ?? 0, p.y ?? c.y ?? Infinity, p.w ?? c.w, p.h ?? c.h);
    });
    const out = resolveFreeLayout(layout, cols, { maxRows: 36 });
    expect(hasOverlap(out)).toBe(false);
    expect(inBounds(out, cols)).toBe(true);
  });
});

describe('createFreeCompactor', () => {
  it('is a valid, frozen react-grid-layout Compactor with an own compact()', () => {
    const c = createFreeCompactor({ maxRows: 30 });
    expect(c.type).toBeNull();
    expect(c.allowOverlap).toBe(true);
    expect(c.preventCollision).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(c, 'compact')).toBe(true);
    expect(Object.isFrozen(c)).toBe(true);
  });
});

import { packLayout } from '../../../app/widgets/freeLayout.js';

describe('packLayout', () => {
  it('slides cards together without overlap, keeping reading order', () => {
    const layout = [
      { i: 'a', x: 0, y: 0, w: 8, h: 10 },
      { i: 'b', x: 30, y: 25, w: 8, h: 10 },
      { i: 'c', x: 12, y: 40, w: 4, h: 5 },
    ];
    const out = packLayout(layout, 48);
    expect(out.find((l) => l.i === 'a')).toMatchObject({ x: 0, y: 0 });
    expect(out.find((l) => l.i === 'b')).toMatchObject({ x: 8, y: 0 });
    expect(out.find((l) => l.i === 'c')).toMatchObject({ x: 16, y: 0 });
    expect(hasOverlap(out)).toBe(false);
  });
  it('returns the same array when already packed', () => {
    const layout = [
      { i: 'a', x: 0, y: 0, w: 8, h: 10 },
      { i: 'b', x: 8, y: 0, w: 8, h: 10 },
    ];
    expect(packLayout(layout, 48)).toBe(layout);
  });
  it('keeps item order and sizes', () => {
    const layout = [
      { i: 'z', x: 40, y: 0, w: 8, h: 10 },
      { i: 'a', x: 0, y: 20, w: 4, h: 5 },
    ];
    const out = packLayout(layout, 48);
    expect(out.map((l) => l.i)).toEqual(['z', 'a']);
    expect(out[1]).toMatchObject({ w: 4, h: 5 });
  });
});
