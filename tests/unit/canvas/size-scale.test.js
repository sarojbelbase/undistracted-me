/**
 * Tests for app/widgets/sizeScale.js: the cell <-> grid-unit conversion that
 * every widget size, resize limit and content tier is built on.
 *
 * Contract under test:
 *   - a cell is 4 grid columns by 5 rows, square via gridMetrics
 *   - cells -> grid -> cells round-trips at every breakpoint
 *   - snapping puts any w/h on the nearest whole cell, never below 1x1
 *   - limits are clamped to the breakpoint's column count
 *   - tiers follow cell area (xs 1, s 2-3, m 4-5, l 6-9, xl 10+)
 */
import { describe, it, expect } from 'vitest';
import {
  CELL_COLS,
  ROWS_PER_CELL,
  cellsToGrid,
  gridToCells,
  snapToCells,
  sizeLimits,
  tierFor,
  isValidSizeSpec,
} from '../../../app/widgets/sizeScale.js';

const BPS = ['lg', 'md', 'sm', 'xs', 'xxs'];
const COLS = { lg: 48, md: 40, sm: 24, xs: 16, xxs: 8 };

describe('cellsToGrid', () => {
  it('uses 4 columns per cell and the breakpoint row scale', () => {
    expect(CELL_COLS).toBe(4);
    expect(cellsToGrid('lg', [2, 2])).toEqual({ w: 8, h: 10 });
    expect(cellsToGrid('sm', [1, 1])).toEqual({ w: 4, h: ROWS_PER_CELL.sm });
  });
});

describe('gridToCells', () => {
  it.each(BPS)('round-trips whole cells at %s', (bp) => {
    for (const c of [1, 2, 3]) {
      for (const r of [1, 2, 3, 4]) {
        const g = cellsToGrid(bp, [c, r]);
        expect(gridToCells(bp, g)).toEqual({ cols: c, rows: r });
      }
    }
  });
  it('never returns less than one cell', () => {
    expect(gridToCells('lg', { w: 1, h: 1 })).toEqual({ cols: 1, rows: 1 });
  });
});

describe('snapToCells', () => {
  it('snaps legacy grid sizes to the nearest cell', () => {
    // 8x8 (old clock) is 1.6 rows -> 2 cells tall -> 10 rows
    expect(snapToCells('lg', { w: 8, h: 8 })).toEqual({ w: 8, h: 10 });
    // 3x4 (old bookmark) -> 1x1
    expect(snapToCells('lg', { w: 3, h: 4 })).toEqual({ w: 4, h: 5 });
  });
  it('is idempotent', () => {
    const once = snapToCells('md', { w: 13, h: 7 });
    expect(snapToCells('md', once)).toEqual(once);
  });
});

describe('sizeLimits', () => {
  const spec = { default: [2, 2], allowed: [[1, 1], [2, 2], [3, 2]] };
  it('is the bounding box of the allowed sizes in grid units', () => {
    expect(sizeLimits('lg', spec)).toEqual({ minW: 4, minH: 5, maxW: 12, maxH: 10 });
  });
  it.each(BPS)('never allows more columns than %s has', (bp) => {
    expect(sizeLimits(bp, spec).maxW).toBeLessThanOrEqual(COLS[bp]);
  });
  it('uses the signature size for the default entry', () => {
    const sig = { ...spec, signature: { lg: [8, 8] } };
    expect(sizeLimits('lg', sig)).toMatchObject({ minH: 5, maxH: 10 });
    expect(allowedGrid('lg', sig).find((g) => g.cells[0] === 2 && g.cells[1] === 2)).toMatchObject({ w: 8, h: 8 });
  });
});

describe('tierFor', () => {
  it.each([
    [1, 1, 'xs'],
    [2, 1, 's'],
    [1, 3, 's'],
    [2, 2, 'm'],
    [3, 2, 'l'],
    [2, 3, 'l'],
    [3, 3, 'l'],
    [4, 3, 'xl'],
    [4, 4, 'xl'],
  ])('%ix%i is %s', (c, r, tier) => {
    expect(tierFor(c, r)).toBe(tier);
  });
});

describe('isValidSizeSpec', () => {
  it('accepts a default that is in the allowed list', () => {
    expect(isValidSizeSpec({ default: [2, 2], allowed: [[1, 1], [2, 2]] })).toBe(true);
  });
  it('rejects a default that is not allowed', () => {
    expect(isValidSizeSpec({ default: [3, 2], allowed: [[1, 1], [2, 2]] })).toBe(false);
  });
  it('rejects non-integer or zero cells and duplicates', () => {
    expect(isValidSizeSpec({ default: [1, 1], allowed: [[0, 2], [1, 1]] })).toBe(false);
    expect(isValidSizeSpec({ default: [1, 1], allowed: [[1.5, 2], [1, 1]] })).toBe(false);
    expect(isValidSizeSpec({ default: [1, 1], allowed: [[1, 1], [1, 1]] })).toBe(false);
  });
});

import {
  applySize,
  createCellSnapConstraint,
  nearestAllowed,
  boundsOf,
  gridMetrics,
  allowedGrid,
  resolveWidgetSize,
} from '../../../app/widgets/sizeScale.js';

describe('nearestAllowed', () => {
  const allowed = [[1, 1], [2, 1], [2, 2], [3, 2]];
  it('returns an allowed size exactly when asked for one', () => {
    expect(nearestAllowed(allowed, 2, 2)).toEqual([2, 2]);
  });
  it('snaps a 4x4 drag down to the largest allowed size', () => {
    expect(nearestAllowed(allowed, 4, 4)).toEqual([3, 2]);
  });
  it('snaps an odd 3x4 to the closest allowed size', () => {
    expect(nearestAllowed(allowed, 3, 4)).toEqual([3, 2]);
  });
  it('snaps tiny drags to 1x1', () => {
    expect(nearestAllowed(allowed, 0.2, 0.3)).toEqual([1, 1]);
  });
  it('prefers the smaller size on an exact tie', () => {
    expect(nearestAllowed([[1, 1], [3, 1]], 2, 1)).toEqual([1, 1]);
  });
});

describe('boundsOf', () => {
  it('is the bounding box of the allowed list', () => {
    expect(boundsOf([[1, 1], [3, 1], [2, 3]])).toEqual({ min: [1, 1], max: [3, 3] });
  });
});

describe('gridMetrics', () => {
  it('keeps the old fixed row height and a cell pitch of 4 columns by the bp row count', () => {
    const m = gridMetrics(1440, { cols: 48, margin: 14, padX: 12, bp: 'lg' });
    expect(m.rowH).toBe(8.5);
    expect(m.pitchX).toBe(4 * (m.colW + 14));
    expect(m.pitchY).toBe(5 * (8.5 + 14));
  });
  it.each([
    [1440, { cols: 48, margin: 14, padX: 12 }],
    [1100, { cols: 40, margin: 16, padX: 12 }],
    [800, { cols: 24, margin: 10, padX: 12 }],
    [600, { cols: 16, margin: 8, padX: 12 }],
    [390, { cols: 8, margin: 6, padX: 12 }],
  ])('stays within half a column of the container at width %i', (w, sp) => {
    expect(Math.abs(gridMetrics(w, sp).gridWidth - w)).toBeLessThanOrEqual(sp.cols / 2);
  });
});

describe('applySize', () => {
  const spec = { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2]], ...boundsOf([[1, 1], [2, 1], [2, 2]]) };
  it('keeps position and snaps a stale size to an allowed one', () => {
    const out = applySize({ i: 'a', x: 3, y: 4, w: 16, h: 30 }, 'lg', spec);
    expect(out).toMatchObject({ i: 'a', x: 3, y: 4, w: 8, h: 10 });
  });
  it('leaves a signature-sized item exactly as it is', () => {
    const sig = { ...spec, signature: { lg: [8, 8] } };
    expect(applySize({ i: 'a', x: 0, y: 0, w: 8, h: 8 }, 'lg', sig)).toMatchObject({ w: 8, h: 8 });
  });
  it('attaches limits from the bounding box', () => {
    expect(applySize({ i: 'a', x: 0, y: 0, w: 4, h: 5 }, 'lg', spec)).toMatchObject({
      minW: 4, minH: 5, maxW: 8, maxH: 10,
    });
  });
  it('never exceeds the breakpoint columns', () => {
    const wide = { default: [1, 1], allowed: [[1, 1], [3, 2]] };
    expect(applySize({ i: 'a', x: 0, y: 0, w: 12, h: 10 }, 'xxs', wide).w).toBeLessThanOrEqual(8);
  });
});

describe('createCellSnapConstraint', () => {
  const spec = { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2]], signature: { lg: [8, 8] } };
  const item = { i: 'a', x: 0, y: 0, w: 8, h: 8 };
  it('snaps a proposed size to an allowed size', () => {
    const c = createCellSnapConstraint('lg', () => spec);
    expect(c.constrainSize(item, 99, 99, 'se', {})).toEqual({ w: 8, h: 8 });
    expect(c.constrainSize(item, 1, 1, 'se', {})).toEqual({ w: 4, h: 5 });
    expect(c.constrainSize(item, 8, 5, 'se', {})).toEqual({ w: 8, h: 5 });
  });
  it('snaps a drag position to cell corners and keeps the card inside the grid', () => {
    const c = createCellSnapConstraint('lg', () => spec);
    expect(c.constrainPosition({ ...item, w: 8 }, 5, 7)).toEqual({ x: 4, y: 5 });
    expect(c.constrainPosition({ ...item, w: 8 }, 41, 0)).toEqual({ x: 40, y: 0 });
    expect(c.constrainPosition({ ...item, w: 7 }, 48, -3)).toEqual({ x: 40, y: 0 });
  });
  it('falls back to whole cells when the widget has no spec', () => {
    const c = createCellSnapConstraint('lg');
    expect(c.constrainSize(item, 11, 13, 'se', {})).toEqual({ w: 12, h: 15 });
  });
});

describe('resolveWidgetSize', () => {
  const cfg = {
    type: 't', x: 4, y: 6, w: 8, h: 8,
    breakpoints: { md: { x: 0, y: 0, w: 8, h: 8 }, sm: { x: 0, y: 0, w: 8, h: 10 } },
    size: { default: [2, 2], allowed: [[1, 1], [2, 2]] },
  };
  it('derives min/max and keeps the configured size as the signature', () => {
    const r = resolveWidgetSize(cfg);
    expect(r.size).toMatchObject({ min: [1, 1], max: [2, 2] });
    expect(r.size.signature).toMatchObject({ lg: [8, 8], md: [8, 8], sm: [8, 10] });
    expect(r).toMatchObject({ x: 4, y: 6, w: 8, h: 8 });
    expect(r.limits.lg).toEqual({ minW: 4, minH: 5, maxW: 8, maxH: 8 });
  });
  it('falls back to cell geometry when no size is configured', () => {
    const r = resolveWidgetSize({ ...cfg, w: undefined, h: undefined });
    expect([r.w, r.h]).toEqual([8, 10]);
  });
});
