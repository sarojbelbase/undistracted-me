/**
 * Tests for app/widgets/sizeScale.js: the cell <-> grid-unit conversion that
 * every widget size, resize limit and content tier is built on.
 *
 * Contract under test:
 *   - a cell is 4 grid columns by a per-breakpoint number of rows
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
  it('accepts min <= default <= max', () => {
    expect(isValidSizeSpec({ default: [2, 2], min: [1, 1], max: [4, 4] })).toBe(true);
  });
  it('rejects a default outside the limits', () => {
    expect(isValidSizeSpec({ default: [5, 2], min: [1, 1], max: [4, 4] })).toBe(false);
  });
  it('rejects non-integer or zero cells', () => {
    expect(isValidSizeSpec({ default: [0, 2], min: [0, 1], max: [4, 4] })).toBe(false);
    expect(isValidSizeSpec({ default: [1.5, 2], min: [1, 1], max: [4, 4] })).toBe(false);
  });
});

import { applyLimits } from '../../../app/widgets/sizeScale.js';

describe('applyLimits', () => {
  const lim = { minW: 4, minH: 5, maxW: 16, maxH: 20 };
  it('adds the limits to a layout item without moving it', () => {
    const out = applyLimits({ i: 'a', x: 3, y: 4, w: 8, h: 10 }, lim);
    expect(out).toMatchObject({ i: 'a', x: 3, y: 4, w: 8, h: 10, ...lim });
  });
  it('clamps a saved size that is outside the limits', () => {
    expect(applyLimits({ i: 'a', x: 0, y: 0, w: 2, h: 2 }, lim)).toMatchObject({ w: 4, h: 5 });
    expect(applyLimits({ i: 'a', x: 0, y: 0, w: 40, h: 40 }, lim)).toMatchObject({ w: 16, h: 20 });
  });
  it('lets a saved size below the old config height stand', () => {
    expect(applyLimits({ i: 'a', x: 0, y: 0, w: 8, h: 5 }, lim).h).toBe(5);
  });
});

import { createCellSnapConstraint } from '../../../app/widgets/sizeScale.js';

describe('createCellSnapConstraint', () => {
  const limits = { minW: 4, minH: 5, maxW: 16, maxH: 20 };
  const item = { i: 'a', x: 0, y: 0, w: 8, h: 10, ...limits };
  it('snaps a proposed size to whole cells', () => {
    const c = createCellSnapConstraint('lg');
    expect(c.constrainSize(item, 9, 12, 'se', {})).toEqual({ w: 8, h: 10 });
    expect(c.constrainSize(item, 11, 13, 'se', {})).toEqual({ w: 12, h: 15 });
  });
  it('respects the item limits', () => {
    const c = createCellSnapConstraint('lg');
    expect(c.constrainSize(item, 1, 1, 'se', {})).toEqual({ w: 4, h: 5 });
    expect(c.constrainSize(item, 99, 99, 'se', {})).toEqual({ w: 16, h: 20 });
  });
});

import { sizePresets, setItemCells } from '../../../app/widgets/sizeScale.js';

describe('sizePresets', () => {
  it('lists only sizes inside min/max, smallest first', () => {
    const list = sizePresets({ default: [2, 2], min: [1, 1], max: [3, 3] });
    expect(list[0]).toEqual([1, 1]);
    expect(list).toContainEqual([2, 2]);
    expect(list).toContainEqual([3, 3]);
    expect(list.every(([c, r]) => c <= 3 && r <= 3)).toBe(true);
  });
  it('always includes the default even if it is not a stock preset', () => {
    const list = sizePresets({ default: [3, 1], min: [1, 1], max: [4, 4] });
    expect(list).toContainEqual([3, 1]);
  });
});

describe('setItemCells', () => {
  const layouts = {
    lg: [{ i: 'a', x: 0, y: 0, w: 8, h: 10 }, { i: 'b', x: 8, y: 0, w: 8, h: 10 }],
    xxs: [{ i: 'a', x: 0, y: 0, w: 8, h: 18 }],
  };
  it('resizes one item at every breakpoint and leaves others alone', () => {
    const out = setItemCells(layouts, 'a', [1, 1]);
    expect(out.lg[0]).toMatchObject({ i: 'a', w: 4, h: 5 });
    expect(out.lg[1]).toEqual(layouts.lg[1]);
    expect(out.xxs[0]).toMatchObject({ w: 4, h: 9 });
  });
  it('does not exceed the breakpoint columns', () => {
    const out = setItemCells(layouts, 'a', [6, 2]);
    expect(out.xxs[0].w).toBe(8);
  });
});
