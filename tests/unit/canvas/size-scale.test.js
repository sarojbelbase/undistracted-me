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
    expect(new Set(Object.values(ROWS_PER_CELL)).size).toBe(1);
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
  const spec = { default: [2, 2], min: [1, 1], max: [6, 6] };
  it('converts min/max cells to grid units', () => {
    expect(sizeLimits('lg', spec)).toEqual({ minW: 4, minH: 5, maxW: 24, maxH: 30 });
  });
  it.each(BPS)('never allows more columns than %s has', (bp) => {
    expect(sizeLimits(bp, spec).maxW).toBeLessThanOrEqual(COLS[bp]);
    expect(sizeLimits(bp, spec).minW).toBeLessThanOrEqual(sizeLimits(bp, spec).maxW);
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
  const spec = { cols: 48, margin: 14, padX: 12 };
  it('makes a cell square: columns and rows span the same pixels', () => {
    const m = gridMetrics(1440, spec);
    const cellW = CELL_COLS * m.colW + (CELL_COLS - 1) * spec.margin;
    const cellH = 5 * m.rowH + 4 * spec.margin;
    expect(Math.abs(cellW - cellH)).toBeLessThanOrEqual(3);
    expect(Math.abs(m.pitchX - m.pitchY)).toBeLessThanOrEqual(5);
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
  const spec = { allowed: [[1, 1], [2, 1], [2, 2]], ...boundsOf([[1, 1], [2, 1], [2, 2]]) };
  it('keeps position and snaps a stale size to an allowed one', () => {
    const out = applySize({ i: 'a', x: 3, y: 4, w: 16, h: 30 }, 'lg', spec);
    expect(out).toMatchObject({ i: 'a', x: 3, y: 4, w: 8, h: 10 });
  });
  it('attaches limits from the bounding box', () => {
    expect(applySize({ i: 'a', x: 0, y: 0, w: 4, h: 5 }, 'lg', spec)).toMatchObject({
      minW: 4, minH: 5, maxW: 8, maxH: 10,
    });
  });
  it('never exceeds the breakpoint columns', () => {
    const wide = { allowed: [[1, 1], [3, 2]], ...boundsOf([[1, 1], [3, 2]]) };
    expect(applySize({ i: 'a', x: 0, y: 0, w: 12, h: 10 }, 'xxs', wide).w).toBeLessThanOrEqual(8);
  });
});

describe('createCellSnapConstraint', () => {
  const allowed = [[1, 1], [2, 1], [2, 2]];
  const item = { i: 'a', x: 0, y: 0, w: 8, h: 10 };
  it('snaps a proposed size to an allowed size', () => {
    const c = createCellSnapConstraint('lg', () => allowed);
    expect(c.constrainSize(item, 9, 12, 'se', {})).toEqual({ w: 8, h: 10 });
    expect(c.constrainSize(item, 99, 99, 'se', {})).toEqual({ w: 8, h: 10 });
    expect(c.constrainSize(item, 1, 1, 'se', {})).toEqual({ w: 4, h: 5 });
  });
  it('falls back to whole cells when the widget has no allowed list', () => {
    const c = createCellSnapConstraint('lg');
    expect(c.constrainSize(item, 11, 13, 'se', {})).toEqual({ w: 12, h: 15 });
  });
});

describe('resolveWidgetSize', () => {
  const cfg = { type: 't', cell: [2, 1], size: { default: [2, 2], allowed: [[1, 1], [2, 2]] } };
  it('derives min/max, lg geometry and limits', () => {
    const r = resolveWidgetSize(cfg);
    expect(r.size).toMatchObject({ min: [1, 1], max: [2, 2] });
    expect(r).toMatchObject({ x: 8, y: 5, w: 8, h: 10 });
    expect(r.limits.lg).toEqual({ minW: 4, minH: 5, maxW: 8, maxH: 10 });
  });
  it('leaves y auto when a widget has no default cell', () => {
    const r = resolveWidgetSize({ ...cfg, cell: undefined });
    expect(r.y).toBeUndefined();
    expect(r.x).toBe(0);
  });
});
