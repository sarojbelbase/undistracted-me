/**
 * Arranging with the keyboard: where a card goes with an arrow key and which
 * size it takes with Shift and an arrow key. Both work in whole cells, like the
 * pointer does.
 *
 * Pure: a layout in, the next layout out, or the same one when there is no step
 * left in that direction.
 */
import { overlaps, resolveFreeLayout } from './freeLayout';
import { allowedGrid, BP_COLS, CELL_COLS, ROWS_PER_CELL } from './sizeScale';

const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const replace = (layout, next) => layout.map((l) => (l.i === next.i ? next : l));

/** The next free place in that direction. It jumps over cards that are in the way. */
export function moveByKey(layout, id, key, { bp, maxRows }) {
  const item = layout.find((l) => l.i === id);
  const [dx, dy] = STEPS[key];
  const others = layout.filter((l) => l.i !== id);
  const stepX = dx * CELL_COLS;
  const stepY = dy * ROWS_PER_CELL[bp];
  let { x, y } = item;
  for (;;) {
    x += stepX;
    y += stepY;
    if (x < 0 || y < 0 || x + item.w > BP_COLS[bp] || y + item.h > maxRows) return layout;
    const next = { ...item, x, y };
    if (!others.some((l) => overlaps(l, next))) return replace(layout, next);
  }
}

/** The next larger or smaller size the widget allows. Its neighbours make room. */
export function resizeByKey(layout, id, key, { bp, spec }) {
  const item = layout.find((l) => l.i === id);
  const [dx, dy] = STEPS[key];
  const side = dx ? 'w' : 'h';
  const other = dx ? 'h' : 'w';
  const sign = dx || dy;
  const next = allowedGrid(bp, spec)
    .filter((g) => (g[side] - item[side]) * sign > 0)
    .toSorted((a, b) => (a[side] - b[side]) * sign || Math.abs(a[other] - item[other]) - Math.abs(b[other] - item[other]))[0];
  if (!next) return layout;
  const { w, h } = next;
  const sized = { ...item, w, h, x: Math.min(item.x, BP_COLS[bp] - w) };
  // `static` for this one pass: the card you resize stays, the others move.
  return resolveFreeLayout(replace(layout, { ...sized, static: true }), BP_COLS[bp])
    .map((l) => (l.i === id ? sized : l));
}

export const isArrowKey = (key) => key in STEPS;
