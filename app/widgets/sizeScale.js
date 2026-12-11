/**
 * Size scale: the one place that turns widget "cells" into react-grid-layout
 * units and back.
 *
 * A cell is CELL_COLS grid columns wide and ROWS_PER_CELL rows tall. The grid's
 * row height is derived from its column width (see `gridMetrics`) so a cell is
 * square at every breakpoint. Every breakpoint's column count (48, 40, 24, 16,
 * 8) is a multiple of CELL_COLS, so cells line up everywhere.
 *
 * A widget declares `size: { default, allowed }` in cells. `allowed` is the
 * explicit list of sizes it was designed for; resizing snaps to the nearest one,
 * so no widget is ever stretched to a size it has no layout for.
 *
 * Saved layouts keep storing grid units; this module is only the translation.
 * Keep it pure: no React, no DOM, no storage.
 */

export const CELL_COLS = 4;
export const CELL_ROWS = 5;

/** Grid rows per cell. The same at every breakpoint: row height adapts instead. */
export const ROWS_PER_CELL = Object.freeze({ lg: 5, md: 5, sm: 5, xs: 5, xxs: 5 });

/** Grid columns per breakpoint (mirrors WidgetGrid's BP_SPECS). */
export const BP_COLS = Object.freeze({ lg: 48, md: 40, sm: 24, xs: 16, xxs: 8 });

const rowsPer = (bp) => ROWS_PER_CELL[bp] ?? CELL_ROWS;

/**
 * Pixel metrics of the grid for a container width, so cells come out square.
 *   colW   : integer column width
 *   rowH   : row height such that CELL_ROWS rows span the same as CELL_COLS columns
 *   pitchX / pitchY : distance between neighbouring cell origins (equal)
 */
export function gridMetrics(width, { cols, margin, padX }) {
  const colW = Math.max(1, Math.round((width - 2 * padX - (cols - 1) * margin) / cols));
  const cellSide = CELL_COLS * colW + (CELL_COLS - 1) * margin;
  const rowH = Math.max(1, Math.round((cellSide - (CELL_ROWS - 1) * margin) / CELL_ROWS));
  return {
    colW,
    rowH,
    pitchX: CELL_COLS * (colW + margin),
    pitchY: CELL_ROWS * (rowH + margin),
    gridWidth: colW * cols + (cols - 1) * margin + 2 * padX,
  };
}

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

/** The allowed `[cols, rows]` closest to a (possibly fractional) size in cells. */
export function nearestAllowed(allowed, cols, rows) {
  let best = allowed[0];
  let bestD = Infinity;
  for (const a of allowed) {
    const d = (a[0] - cols) ** 2 + (a[1] - rows) ** 2;
    if (d < bestD || (d === bestD && a[0] * a[1] < best[0] * best[1])) {
      best = a;
      bestD = d;
    }
  }
  return best;
}

/** Bounding box of an allowed list: `{ min, max }` in cells. */
export function boundsOf(allowed) {
  return {
    min: [Math.min(...allowed.map((a) => a[0])), Math.min(...allowed.map((a) => a[1]))],
    max: [Math.max(...allowed.map((a) => a[0])), Math.max(...allowed.map((a) => a[1]))],
  };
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

const sameCells = (a, b) => a[0] === b[0] && a[1] === b[1];

/** True when `spec` is `{ default, allowed }`: whole cells, default among allowed, no duplicates. */
export function isValidSizeSpec(spec) {
  if (!spec || !isCells(spec.default) || !Array.isArray(spec.allowed)) return false;
  if (spec.allowed.length === 0 || !spec.allowed.every(isCells)) return false;
  if (!spec.allowed.some((a) => sameCells(a, spec.default))) return false;
  return spec.allowed.every((a, i) => spec.allowed.findIndex((b) => sameCells(a, b)) === i);
}

const BP_KEYS = ['md', 'sm', 'xs', 'xxs'];

/**
 * Resolve a widget config's `size` into grid geometry. Returns the config with:
 *   - `size.min` / `size.max`: bounding box of `size.allowed`
 *   - `x`/`y`/`w`/`h` (lg): `cell: [cx, cy]` is the default position in cells
 *     (omit it and the widget takes the first free slot); `w`/`h` come from
 *     `size.default`
 *   - `breakpoints[bp]` w/h from `size.default`, y left to auto-placement
 *   - `limits[bp]`: react-grid-layout min/max for the resize handles
 */
export function resolveWidgetSize(config) {
  const { size, cell } = config;
  const { min, max } = boundsOf(size.allowed);
  const spec = { ...size, min, max };
  const geo = (bp, pos) => {
    const base = cellsToGrid(bp, size.default);
    const w = Math.min(pos?.w ?? base.w, BP_COLS[bp]);
    const h = pos?.h ?? base.h;
    return { ...pos, x: Math.max(0, Math.min(pos?.x ?? 0, BP_COLS[bp] - w)), w, h };
  };
  const lgPos = cell
    ? { x: cell[0] * CELL_COLS, y: cell[1] * CELL_ROWS }
    : { x: 0 };
  const lg = geo('lg', lgPos);
  const breakpoints = { ...config.breakpoints };
  for (const bp of BP_KEYS) breakpoints[bp] = geo(bp, config.breakpoints?.[bp]);
  const limits = Object.fromEntries(
    ['lg', ...BP_KEYS].map((bp) => [bp, sizeLimits(bp, spec)]),
  );
  return { ...config, size: spec, x: lg.x, y: lgPos.y, w: lg.w, h: lg.h, breakpoints, limits };
}

/**
 * Snap a layout item's size to the nearest allowed size, and attach the
 * react-grid-layout limits. Position is never touched.
 */
export function applySize(item, bp, spec) {
  const { cols, rows } = {
    cols: item.w / CELL_COLS,
    rows: item.h / rowsPer(bp),
  };
  const [c, r] = nearestAllowed(spec.allowed, cols, rows);
  const { w, h } = cellsToGrid(bp, [Math.min(c, BP_COLS[bp] / CELL_COLS), r]);
  const { minW, minH, maxW, maxH } = sizeLimits(bp, spec);
  return { ...item, w, h, minW, minH, maxW, maxH };
}

/**
 * react-grid-layout constraint (v2 `constraints` prop) that snaps a resize to
 * the nearest size the widget allows. `allowedFor(item)` returns that widget's
 * allowed list. The grid moves in fine units internally; the user only ever
 * sees the allowed sizes.
 */
export function createCellSnapConstraint(bp, allowedFor) {
  return {
    name: 'cell-snap',
    constrainSize(item, w, h) {
      const allowed = allowedFor?.(item);
      if (!allowed?.length) return snapToCells(bp, { w, h });
      const [c, r] = nearestAllowed(allowed, w / CELL_COLS, h / rowsPer(bp));
      const cap = BP_COLS[bp] / CELL_COLS;
      return cellsToGrid(bp, [Math.min(c, cap), r]);
    },
  };
}
