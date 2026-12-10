/**
 * Size scale: the one place that turns widget "cells" into react-grid-layout
 * units and back.
 *
 * A cell is CELL_COLS grid columns wide and ROWS_PER_CELL[bp] rows tall. The row
 * count changes per breakpoint so a cell stays roughly square as the column
 * width changes. Every breakpoint's column count (48, 40, 24, 16, 8) is a
 * multiple of CELL_COLS, so cells line up everywhere.
 *
 * Saved layouts keep storing grid units; this module is only the translation.
 * Keep it pure: no React, no DOM, no storage.
 */

export const CELL_COLS = 4;

/** Grid rows per cell, per breakpoint. */
export const ROWS_PER_CELL = Object.freeze({ lg: 5, md: 5, sm: 6, xs: 8, xxs: 9 });

/** Grid columns per breakpoint (mirrors WidgetGrid's BP_SPECS). */
export const BP_COLS = Object.freeze({ lg: 48, md: 40, sm: 24, xs: 16, xxs: 8 });

const rowsPer = (bp) => ROWS_PER_CELL[bp] ?? ROWS_PER_CELL.lg;

/** Cells `[cols, rows]` to grid units `{ w, h }`. */
export function cellsToGrid(bp, [cols, rows]) {
  return { w: cols * CELL_COLS, h: rows * rowsPer(bp) };
}

/** Grid units to the nearest whole cells, never below 1x1. */
export function gridToCells(bp, { w, h }) {
  return {
    cols: Math.max(1, Math.round(w / CELL_COLS)),
    rows: Math.max(1, Math.round(h / rowsPer(bp))),
  };
}

/** Snap a grid size onto the nearest whole cell. */
export function snapToCells(bp, size) {
  const { cols, rows } = gridToCells(bp, size);
  return cellsToGrid(bp, [cols, rows]);
}

/**
 * react-grid-layout min/max for a size spec at a breakpoint. The max is capped
 * at the breakpoint's column count.
 */
export function sizeLimits(bp, spec) {
  const cap = BP_COLS[bp] ?? BP_COLS.lg;
  const min = cellsToGrid(bp, spec.min);
  const max = cellsToGrid(bp, spec.max);
  const maxW = Math.min(max.w, cap);
  return { minW: Math.min(min.w, maxW), minH: min.h, maxW, maxH: max.h };
}

/** Content tier from cell area: xs 1, s 2-3, m 4-5, l 6-9, xl 10+. */
export function tierFor(cols, rows) {
  const area = cols * rows;
  if (area <= 1) return 'xs';
  if (area <= 3) return 's';
  if (area <= 5) return 'm';
  if (area <= 9) return 'l';
  return 'xl';
}

const isCells = (v) =>
  Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n >= 1);

/** True when `spec` is `{ default, min, max }` of whole cells with min <= default <= max. */
export function isValidSizeSpec(spec) {
  if (!spec || !isCells(spec.default) || !isCells(spec.min) || !isCells(spec.max)) return false;
  return [0, 1].every(
    (i) => spec.min[i] <= spec.default[i] && spec.default[i] <= spec.max[i],
  );
}

const BP_KEYS = ['md', 'sm', 'xs', 'xxs'];

/**
 * Resolve a widget config's `size` into grid geometry. Returns the config with:
 *   - `w`/`h` (lg) and `breakpoints[bp].w/h` derived from `size.default`
 *     (an explicit `w`/`h` on a breakpoint still wins; `x` is pulled in so the
 *     card never overhangs the breakpoint's columns)
 *   - `limits[bp]`: react-grid-layout min/max for the resize handles
 */
export function resolveWidgetSize(config) {
  const { size } = config;
  const geo = (bp, pos) => {
    const base = cellsToGrid(bp, size.default);
    const w = Math.min(pos?.w ?? base.w, BP_COLS[bp]);
    const h = pos?.h ?? base.h;
    return { ...pos, x: Math.max(0, Math.min(pos?.x ?? 0, BP_COLS[bp] - w)), w, h };
  };
  const lg = geo('lg', { x: config.x, y: config.y, w: config.w, h: config.h });
  const breakpoints = { ...config.breakpoints };
  for (const bp of BP_KEYS) breakpoints[bp] = geo(bp, config.breakpoints?.[bp]);
  const limits = Object.fromEntries(
    ['lg', ...BP_KEYS].map((bp) => [bp, sizeLimits(bp, size)]),
  );
  return { ...config, x: lg.x, w: lg.w, h: lg.h, breakpoints, limits };
}

/**
 * Attach react-grid-layout limits to a layout item and clamp its size into
 * them. Position is never touched.
 */
export function applyLimits(item, { minW, minH, maxW, maxH }) {
  const w = Math.min(Math.max(item.w, minW), maxW);
  const h = Math.min(Math.max(item.h, minH), maxH);
  return { ...item, w, h, minW, minH, maxW, maxH };
}
