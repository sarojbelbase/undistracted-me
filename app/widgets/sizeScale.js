/**
 * Size scale: the one place that turns widget "cells" into react-grid-layout
 * units and back.
 *
 * A cell is CELL_COLS grid columns wide and ROWS_PER_CELL[bp] rows tall. The row
 * count changes per breakpoint so a cell stays roughly square as the column
 * width changes. Every breakpoint's column count (48, 40, 24, 16, 8) is a
 * multiple of CELL_COLS, so cells line up everywhere.
 *
 * A widget declares `size: { default, allowed, signature }`:
 *   - `allowed`: the explicit list of cell sizes it was designed for. Resizing
 *     snaps to the nearest one.
 *   - `signature`: the widget's original default size in raw grid units per
 *     breakpoint (`{ lg: [w, h], md: ... }`). It stands in for the `default`
 *     entry of `allowed`, so the widget keeps the exact size it always had.
 *
 * Saved layouts keep storing grid units; this module is only the translation.
 * Keep it pure: no React, no DOM, no storage.
 */

export const CELL_COLS = 4;

/** Grid rows per cell, per breakpoint. */
export const ROWS_PER_CELL = Object.freeze({ lg: 5, md: 5, sm: 6, xs: 8, xxs: 9 });

/** Grid columns per breakpoint (mirrors WidgetGrid's BP_SPECS). */
export const BP_COLS = Object.freeze({ lg: 48, md: 40, sm: 24, xs: 16, xxs: 8 });

/** Grid row height in px (react-grid-layout `rowHeight`). */
export const ROW_HEIGHT = 8.5;

const rowsPer = (bp) => ROWS_PER_CELL[bp] ?? ROWS_PER_CELL.lg;

/**
 * Pixel metrics of the grid for a container width.
 *   colW   : integer column width
 *   pitchX / pitchY : distance between neighbouring cell origins
 */
export function gridMetrics(width, { cols, margin, padX, bp = 'lg' }) {
  const colW = Math.max(1, Math.round((width - 2 * padX - (cols - 1) * margin) / cols));
  return {
    colW,
    rowH: ROW_HEIGHT,
    pitchX: CELL_COLS * (colW + margin),
    pitchY: rowsPer(bp) * (ROW_HEIGHT + margin),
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
 * The sizes a widget can take at a breakpoint, in grid units. The `default`
 * entry uses the widget's signature size for that breakpoint when it has one.
 * Each entry keeps its `cells` so content can branch on whole cells.
 */
export function allowedGrid(bp, spec) {
  const cap = BP_COLS[bp] ?? BP_COLS.lg;
  const sig = spec.signature?.[bp];
  return spec.allowed.map(([c, r]) => {
    const isDefault = c === spec.default[0] && r === spec.default[1];
    const g = isDefault && sig ? { w: sig[0], h: sig[1] } : cellsToGrid(bp, [c, r]);
    return { w: Math.min(g.w, cap), h: g.h, cells: [c, r] };
  });
}

/** The allowed grid size closest to `{ w, h }` (distance measured in cells). */
export function nearestGrid(bp, spec, { w, h }) {
  const rows = rowsPer(bp);
  let best = null;
  let bestD = Infinity;
  for (const g of allowedGrid(bp, spec)) {
    const d = ((g.w - w) / CELL_COLS) ** 2 + ((g.h - h) / rows) ** 2;
    if (d < bestD || (d === bestD && g.w * g.h < best.w * best.h)) {
      best = g;
      bestD = d;
    }
  }
  return best;
}

/** Whole cells a layout item occupies: the cells of the allowed size it sits on. */
export function cellsOfItem(bp, spec, item) {
  const [cols, rows] = nearestGrid(bp, spec, item).cells;
  return { cols, rows };
}

/** react-grid-layout min/max for a size spec at a breakpoint. */
export function sizeLimits(bp, spec) {
  const list = allowedGrid(bp, spec);
  return {
    minW: Math.min(...list.map((g) => g.w)),
    minH: Math.min(...list.map((g) => g.h)),
    maxW: Math.max(...list.map((g) => g.w)),
    maxH: Math.max(...list.map((g) => g.h)),
  };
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
 *   - `size.min` / `size.max`: bounding box of `size.allowed`, in cells
 *   - `size.signature`: the configured `w`/`h` (lg and per breakpoint), the
 *     exact grid size the default has always had; it stands in for the
 *     `default` entry of `allowed`. Without `w`/`h` the default is cell-based.
 *   - `x`/`y` stay as configured
 *   - `limits[bp]`: react-grid-layout min/max for the resize handles
 */
export function resolveWidgetSize(config) {
  const { size } = config;
  const { min, max } = boundsOf(size.allowed);
  // The widget's configured w/h (lg and per breakpoint) is its signature size.
  const signature = {};
  if (config.w && config.h) signature.lg = [config.w, config.h];
  for (const bp of BP_KEYS) {
    const b = config.breakpoints?.[bp];
    if (b?.w && b?.h) signature[bp] = [b.w, b.h];
  }
  const spec = { ...size, min, max, signature };
  const geo = (bp, pos) => {
    const d = allowedGrid(bp, spec).find(
      (g) => g.cells[0] === size.default[0] && g.cells[1] === size.default[1],
    );
    const w = Math.min(pos?.w ?? d.w, BP_COLS[bp]);
    const h = pos?.h ?? d.h;
    return { ...pos, x: Math.max(0, Math.min(pos?.x ?? 0, BP_COLS[bp] - w)), w, h };
  };
  const lg = geo('lg', { x: config.x, y: config.y, w: config.w, h: config.h });
  const breakpoints = { ...config.breakpoints };
  for (const bp of BP_KEYS) breakpoints[bp] = geo(bp, config.breakpoints?.[bp]);
  const limits = Object.fromEntries(
    ['lg', ...BP_KEYS].map((bp) => [bp, sizeLimits(bp, spec)]),
  );
  return { ...config, size: spec, x: lg.x, y: config.y, w: lg.w, h: lg.h, breakpoints, limits };
}

/**
 * Snap a layout item's size to the nearest allowed size, and attach the
 * react-grid-layout limits. Position is never touched.
 */
export function applySize(item, bp, spec) {
  const { w, h } = nearestGrid(bp, spec, item);
  const { minW, minH, maxW, maxH } = sizeLimits(bp, spec);
  return { ...item, w, h, minW, minH, maxW, maxH };
}

/**
 * react-grid-layout constraint (v2 `constraints` prop) that snaps a resize to
 * the nearest size the widget allows. `specFor(item)` returns that widget's
 * size spec. The grid moves in fine units internally; the user only ever sees
 * the allowed sizes.
 */
export function createCellSnapConstraint(bp, specFor) {
  return {
    name: 'cell-snap',
    // Moving: the top-left corner always lands on a cell corner (a dot), like
    // placing a widget on a phone home screen.
    constrainPosition(item, x, y) {
      const rows = rowsPer(bp);
      const maxX = Math.max(0, (BP_COLS[bp] ?? BP_COLS.lg) - (item.w ?? CELL_COLS));
      return {
        x: Math.min(Math.round(x / CELL_COLS) * CELL_COLS, Math.floor(maxX / CELL_COLS) * CELL_COLS),
        y: Math.max(0, Math.round(y / rows) * rows),
      };
    },
    constrainSize(item, w, h) {
      const spec = specFor?.(item);
      if (!spec?.allowed?.length) return snapToCells(bp, { w, h });
      const g = nearestGrid(bp, spec, { w, h });
      return { w: g.w, h: g.h };
    },
  };
}
