/**
 * freeLayout: "canvas mode" placement for react-grid-layout.
 *
 * Goal: widgets stay exactly where the user puts them (no gravity pulling them
 * up) AND two widgets can never occupy the same cells.
 *
 * Why react-grid-layout alone cannot do this. Its only no-overlap guard,
 * `preventCollision`, runs inside a user drag. `noCompactor.compact()` is just
 * a clone, so every other way a layout reaches the grid is unguarded: config
 * defaults, a newly added widget (`y: Infinity` lands below the fold), the
 * per-breakpoint `h` floor growing a card into its neighbour, a breakpoint
 * switch, profile overlays. Gravity hid all of that by re-packing on every
 * pass. Free mode exposed it.
 *
 * The fix is one invariant, enforced in one pure function, called from every
 * entry point:
 *
 *   1. data path: WidgetGrid runs `resolveFreeLayout` over every breakpoint
 *      before react-grid-layout sees the layouts.
 *   2. library path: `createFreeCompactor` wraps the same function as a
 *      `Compactor`, which react-grid-layout calls on mount, child changes,
 *      breakpoint changes and on EVERY drag event. In 2.4 the drag placeholder
 *      is read back from the compacted layout, so the ghost shows the real
 *      landing spot while the card follows the cursor.
 *
 * Placement rules (stable, deterministic, idempotent):
 *   - an item that collides with nothing never moves (no gravity): such items
 *     are pinned before any colliding item is placed;
 *   - colliding items are placed in (y, x) order, so the upper-left widget
 *     keeps its spot and the later one moves to the NEAREST free spot;
 *   - the item being dragged (`moved`) is placed last, so it yields and its
 *     neighbours do not shuffle;
 *   - `y: Infinity` means "auto": first free slot scanning top-left, so a new
 *     widget appears on screen instead of below the fold.
 *
 * Keep this module pure: no React, no DOM, no storage.
 */

const OVERFLOW_PENALTY = 1e6;

const finite = (v, fallback) => (Number.isFinite(v) ? v : fallback);

/** True when the two grid rectangles share at least one cell. */
export const overlaps = (a, b) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const collidesAny = (placed, rect) => {
  for (let i = 0; i < placed.length; i++) {
    if (overlaps(placed[i], rect)) return true;
  }
  return false;
};

/** Clamp geometry into the grid. `y: Infinity` is preserved as the auto marker. */
function normalise(item, cols) {
  const w = Math.min(Math.max(1, Math.round(finite(item.w, 1))), cols);
  const h = Math.max(1, Math.round(finite(item.h, 1)));
  const auto = item.y === Infinity;
  const x = Math.min(Math.max(0, Math.round(finite(item.x, 0))), cols - w);
  const y = auto ? Infinity : Math.max(0, Math.round(finite(item.y, 0)));
  return { x, y, w, h, auto };
}

/** First free slot scanning rows top to bottom, then columns left to right. */
function firstFit(placed, rect, cols) {
  let floor = 0;
  for (let i = 0; i < placed.length; i++) {
    floor = Math.max(floor, placed[i].y + placed[i].h);
  }
  const maxX = cols - rect.w;
  for (let y = 0; y <= floor; y++) {
    for (let x = 0; x <= maxX; x++) {
      if (!collidesAny(placed, { x, y, w: rect.w, h: rect.h })) return { x, y };
    }
  }
  return { x: 0, y: floor };
}

/**
 * Nearest free slot to the wanted position.
 *
 * Candidate coordinates are the wanted x/y, the grid edges, and every edge of
 * every placed item (flush against it on either side). The closest free
 * rectangle to a point always sits on one of those lines, so this is exact,
 * not a heuristic, and stays tiny: (2n + 3)^2 candidates for n widgets.
 *
 * Cost is distance in grid units with rows weighted by `rowWeight`
 * (row pitch / column pitch, ~0.75 here), plus a large penalty for slots
 * below `maxRows` so on-screen slots always win when one exists.
 */
function nearestFree(placed, rect, cols, maxRows, rowWeight) {
  const maxX = cols - rect.w;
  const xs = new Set([rect.x, 0, maxX]);
  const ys = new Set([rect.y, 0]);
  for (let i = 0; i < placed.length; i++) {
    const p = placed[i];
    xs.add(p.x + p.w);
    xs.add(p.x - rect.w);
    ys.add(p.y + p.h);
    ys.add(p.y - rect.h);
  }
  const lastVisibleY = Number.isFinite(maxRows) ? maxRows - rect.h : Infinity;

  const candidates = [];
  for (const x of xs) {
    if (x < 0 || x > maxX) continue;
    for (const y of ys) {
      if (y < 0) continue;
      const dx = x - rect.x;
      const dy = (y - rect.y) * rowWeight;
      const overflow = y > lastVisibleY ? OVERFLOW_PENALTY + (y - lastVisibleY) : 0;
      candidates.push({ x, y, cost: dx * dx + dy * dy + overflow });
    }
  }
  candidates.sort((a, b) => a.cost - b.cost || a.y - b.y || a.x - b.x);

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!collidesAny(placed, { x: c.x, y: c.y, w: rect.w, h: rect.h })) return c;
  }
  return firstFit(placed, rect, cols); // unreachable in practice: safety net
}

// Placement priority:
//   0 statics
//   1 settled items: collide with nothing in the input, so they are pinned
//     FIRST and can never be displaced by a neighbour that has to move
//   2 colliding items, top-left first (the upper-left widget keeps its spot)
//   3 auto-placed items (`y: Infinity`)
//   4 the item being dragged (`moved`), so it yields and neighbours stay put
const tierOf = (item, rect, settled) => {
  if (item.static) return 0;
  if (item.moved) return 4;
  if (rect.auto) return 3;
  return settled ? 1 : 2;
};

/**
 * Resolve a layout into a collision-free one without gravity.
 *
 * Returns the SAME array reference when nothing needs to change, so callers
 * (useMemo, react-grid-layout's deepEqual) stay cheap and stable.
 *
 * @param {Array<{i:string,x:number,y:number,w:number,h:number}>} layout
 * @param {number} cols  Column count of the breakpoint.
 * @param {{maxRows?: number, rowWeight?: number}} [opts]
 *   maxRows   - visible rows; on-screen slots are preferred over scrolling.
 *   rowWeight - row pitch / column pitch for "nearest" (default 0.75).
 * @returns {Array} Collision-free layout, input order preserved.
 */
export function resolveFreeLayout(layout, cols, opts = {}) {
  if (!Array.isArray(layout) || layout.length === 0) return layout;
  const { maxRows = Infinity, rowWeight = 0.75 } = opts;

  const rects = layout.map((item) => normalise(item, cols));

  // "Settled" = overlaps no other settled-candidate. Dragged and auto items are
  // ignored as obstacles so a card dropped on a neighbour never marks that
  // neighbour as colliding.
  const settled = rects.map((r, a) => {
    if (layout[a].static || layout[a].moved || r.auto) return false;
    for (let b = 0; b < rects.length; b++) {
      if (b === a || layout[b].moved || rects[b].auto) continue;
      if (overlaps(r, rects[b])) return false;
    }
    return true;
  });

  const order = layout
    .map((_, index) => index)
    .sort((a, b) => {
      const ta = tierOf(layout[a], rects[a], settled[a]);
      const tb = tierOf(layout[b], rects[b], settled[b]);
      if (ta !== tb) return ta - tb;
      if (ta <= 2) {
        return rects[a].y - rects[b].y || rects[a].x - rects[b].x || a - b;
      }
      return a - b;
    });

  const placed = [];
  const out = new Array(layout.length);
  let changed = false;

  for (const index of order) {
    const source = layout[index];
    const rect = rects[index];
    let pos;
    if (rect.auto) {
      pos = firstFit(placed, rect, cols);
    } else if (!collidesAny(placed, rect)) {
      pos = { x: rect.x, y: rect.y };
    } else {
      pos = nearestFree(placed, rect, cols, maxRows, rowWeight);
    }

    const unchanged =
      pos.x === source.x &&
      pos.y === source.y &&
      rect.w === source.w &&
      rect.h === source.h &&
      !source.moved;
    if (unchanged) {
      out[index] = source;
    } else {
      changed = true;
      out[index] = { ...source, x: pos.x, y: pos.y, w: rect.w, h: rect.h, moved: false };
    }
    placed.push({ x: pos.x, y: pos.y, w: rect.w, h: rect.h });
  }

  return changed ? out : layout;
}

/**
 * Pack a layout: every item slides to the first free slot, scanning top to
 * bottom then left to right, keeping the current reading order. Sizes are
 * untouched and the result never overlaps. Returns the same array when
 * nothing moves.
 */
export function packLayout(layout, cols) {
  if (!Array.isArray(layout) || layout.length < 2) return layout;
  const order = layout
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.y - b.item.y || a.item.x - b.item.x || a.index - b.index);
  const auto = order.map(({ item }) => ({ ...item, y: Infinity }));
  const resolved = resolveFreeLayout(auto, cols);
  const out = new Array(layout.length);
  let changed = false;
  order.forEach(({ item, index }, i) => {
    const { x, y } = resolved[i];
    if (x === item.x && y === item.y) out[index] = item;
    else {
      changed = true;
      out[index] = { ...item, x, y };
    }
  });
  return changed ? out : layout;
}

/** True when any two items in the layout share a cell. */
export function hasOverlap(layout) {
  if (!Array.isArray(layout)) return false;
  for (let a = 0; a < layout.length; a++) {
    for (let b = a + 1; b < layout.length; b++) {
      if (overlaps(layout[a], layout[b])) return true;
    }
  }
  return false;
}

/**
 * react-grid-layout `Compactor` for free placement.
 *
 * `allowOverlap: true` tells the library NOT to shove neighbours around while
 * dragging (its built-in null-compaction behaviour swaps items vertically,
 * which is how widgets "got lost"). The invariant is enforced here instead,
 * on every compaction pass the library makes.
 *
 * Build one per `maxRows` and keep the reference stable: the library re-syncs
 * the layout when the compactor identity changes, which is what we want when
 * the viewport height changes.
 *
 * @param {{maxRows?: number, rowWeight?: number}} [opts]
 */
export function createFreeCompactor(opts = {}) {
  return Object.freeze({
    type: null,
    allowOverlap: true,
    preventCollision: false,
    compact: (layout, cols) => resolveFreeLayout(layout, cols, opts),
  });
}

/**
 * The phone's compactor: one column, so a card in hand goes between two others
 * and the rest close up. "Nearest free place" would send it back to where it came
 * from, as in a full column that is the only gap.
 *
 * Where it goes is read from the others packed without it, so what moves aside for
 * it cannot change the answer (no flicker).
 *
 * @param {{maxRows?: number, rowWeight?: number, isResizing?: () => boolean}} [opts]
 *   for a layout with no card in hand. A top or left grip moves its card too, so
 *   `isResizing` says it is not one.
 */
export function createStackCompactor(opts = {}) {
  return Object.freeze({
    type: null,
    allowOverlap: true,
    preventCollision: false,
    compact: (layout, cols) => {
      const inHand = layout.find((l) => l.moved);
      if (!inHand || opts.isResizing?.()) return resolveFreeLayout(layout, cols, opts);
      const others = packLayout(layout.filter((l) => l !== inHand), cols)
        .toSorted((a, b) => a.y - b.y || a.x - b.x);
      const middle = inHand.x + inHand.w / 2;
      const before = (o) => o.y + o.h / 2 <= inHand.y
        || (o.y <= inHand.y && o.w < cols && inHand.w < cols && o.x + o.w <= middle);
      const at = others.findIndex((o) => !before(o));
      const order = at === -1 ? [...others, inHand] : others.toSpliced(at, 0, inHand);
      const placed = new Map(
        resolveFreeLayout(order.map((l) => ({ ...l, moved: false, y: Infinity })), cols).map((l) => [l.i, l]),
      );
      return layout.map((l) => ({ ...l, x: placed.get(l.i).x, y: placed.get(l.i).y, moved: false }));
    },
  });
}
