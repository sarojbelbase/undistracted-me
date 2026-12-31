import { PlusSquare } from "../icons";
import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { Responsive, useContainerWidth } from "react-grid-layout";
import { absoluteStrategy } from "react-grid-layout/core";
import "react-grid-layout/css/styles.css";


import { WIDGET_REGISTRY } from "./index";
import { WIDGET_COMPONENTS } from "./components";
import { STORAGE_KEYS } from "../constants/storageKeys";
import { useWidgetInstancesStore } from "../store/useWidgetInstancesStore";
import { useSettingsStore } from "../store";
import { useUIStore } from "../store/useUIStore";
import { WidgetActionsContext } from "./WidgetActionsContext";
import { createFreeCompactor, createStackCompactor, resolveFreeLayout, packLayout } from "./freeLayout";
import { holdToDrag } from "./touchDrag";
import {
  applySize, cellsOfItem, tierFor, createCellSnapConstraint, gridMetrics, CELL_COLS, ROW_HEIGHT, ROWS_PER_CELL,
} from "./sizeScale";
import { WidgetSizeContext } from "./WidgetSizeContext";
import { isArrowKey, moveByKey, resizeByKey } from "./arrangeKeys";
import { ErrorBoundary, WidgetErrorFallback } from "../components/ui/ErrorBoundary";
import { EmptyState } from "../components/ui/EmptyState";
import { PillButton } from "../components/ui/PillButton";
import { snackbar } from "../components/ui/Snackbar";
import { ARRANGE, WIDGET_PLACE } from "../constants/copy";

const LAYOUT_KEY = STORAGE_KEYS.WIDGET_LAYOUT;

// Consistent horizontal margin (container edge padding) across all breakpoints.
// Vertical padding per breakpoint is preserved in BP_SPECS for fine-tuning.
const WIDGETGRID_X_MARGIN = 12;

// The canvas scroll container in App.jsx reserves a 64px (`pt-16`) top bar for
// the mode buttons, so the widget grid's visible area is the viewport minus this
// offset (plus the grid's own vertical padding).
const TOP_BAR_OFFSET = 64;
// Edge auto-scroll while dragging: how close to the edge (px) and how fast (px/frame).
const EDGE_SCROLL_ZONE = 72;
const EDGE_SCROLL_MAX = 22;

/** Nearest ancestor that scrolls vertically (the canvas wrapper in CanvasView). */
const findScrollParent = (el) => {
  for (let node = el?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return null;
};

const BP_SPECS = [
  { name: "lg", minW: 1200, cols: 48, margin: 14, padding: 14 },
  { name: "md", minW: 996, cols: 40, margin: 16, padding: 16 },
  { name: "sm", minW: 768, cols: 24, margin: 10, padding: 10 },
  { name: "xs", minW: 480, cols: 16, margin: 8, padding: 8 },
  { name: "xxs", minW: 0, cols: 8, margin: 6, padding: 6 },
];

const RGL_BREAKPOINTS = Object.fromEntries(
  BP_SPECS.map((s) => [s.name, s.minW]),
);
const RGL_COLS = Object.fromEntries(BP_SPECS.map((s) => [s.name, s.cols]));
const RGL_MARGIN = Object.fromEntries(
  BP_SPECS.map((s) => [s.name, [s.margin, s.margin]]),
);
// containerPadding: [horizontal, vertical]: horizontal is the consistent
// WIDGETGRID_X_MARGIN; vertical stays per-breakpoint for layout tuning.
const RGL_PADDING = Object.fromEntries(
  BP_SPECS.map((s) => [s.name, [WIDGETGRID_X_MARGIN, s.padding]]),
);

const byTouch = () => globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;

const BP_NAMES = BP_SPECS.map((s) => s.name);

// Stable RGL config objects: hoisted so their identity doesn't change on every
// WidgetGrid render (RGL memoizes internally on these references). Placement is
// free (no gravity) but never overlapping: see ./freeLayout.js for the
// compactor. `scale: 1` is the required PositionStrategy field the absolute
// strategy defaults in practice.
// Every card is resizable while arranging, by a grip on each edge and corner; see
// .um-resize-handle.
const RESIZE_HANDLES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
const NO_HANDLES = [];
const renderResizeHandle = (axis, ref) => (
  <span
    ref={ref}
    className={`um-resize-handle um-resize-handle--${axis}`}
    aria-hidden="true"
    onMouseDown={(e) => e.stopPropagation()}
  />
);
// In arrange mode the whole card is the drag surface, apart from its grips.
const DRAG_CANCEL = ".um-resize-handle";
/** How long the size stays on the card after a key press. */
const KEY_SIZE_MS = 900;
/** The grid has taken up a key press well before this. */
const KEY_SETTLE_MS = 400;

// Structural equality across every breakpoint's layout items (i, x, y, w, h).
// Must compare ALL breakpoints: not just lg: because a drag at md/sm/xs/xxs
// only mutates that breakpoint's array; an lg-only compare would treat the
// change as "unchanged", discard it and the layout would revert on reload.
function layoutsEqual(a, b) {
  return BP_NAMES.every((bp) => sameItems(a[bp] || [], b[bp] || []));
}

const sameItems = (a, b) => a.length === b.length && a.every((x, i) => {
  const y = b[i];
  return x.i === y.i && x.x === y.x && x.y === y.y && x.w === y.w && x.h === y.h;
});

function quantizeWidth(width) {
  const { cols, margin } =
    BP_SPECS.find((s) => width >= s.minW) ?? BP_SPECS.at(-1);
  const { gridWidth } = gridMetrics(width, { cols, margin, padX: WIDGETGRID_X_MARGIN });
  // Clamp: never exceed the actual container width: otherwise RGL
  // over-estimates available space and right-edge items eat into the
  // containerPadding, breaking the symmetrical 12px margin.
  return Math.min(gridWidth, width);
}

// O(1) lookup: type → registry entry (includes Component)
const REG_MAP = Object.fromEntries(WIDGET_REGISTRY.map((w) => [w.type, w]));

/** One breakpoint's saved cards, without anything that is not one. */
const savedCards = (items) => (Array.isArray(items) ? items.filter((l) => l && typeof l === "object") : []);

const loadLayouts = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "null");
    if (saved && typeof saved === "object" && !Array.isArray(saved))
      return Object.fromEntries(Object.entries(saved).map(([bp, items]) => [bp, savedCards(items)]));
  } catch {
    /* ignore */
  }
  return {};
};

// Memoized widget cell: isolates each widget subtree from grid re-renders.
// react-grid-layout fires onLayoutChange per drag pixel, re-rendering the whole
// grid. Without memo that re-rendered all 16 widgets' internals at 60Hz during
// a drag. The context value + onRemove are memoized per (id) so React.memo
// actually pays off: otherwise the fresh `{ id, duplicate }` object and inline
// arrows would defeat it and force every BaseWidget subtree to re-render.
const WidgetCell = React.memo(function WidgetCell({
  id,
  type,
  onRemoveInstance,
  duplicateInstance,
  cols = 2,
  rows = 2,
}) {
  const sizeValue = useMemo(
    () => ({ cols, rows, tier: tierFor(cols, rows) }),
    [cols, rows],
  );
  const onRemove = useMemo(
    () => (onRemoveInstance ? () => onRemoveInstance(id) : undefined),
    [onRemoveInstance, id],
  );
  const contextValue = useMemo(
    () => ({
      id,
      type,
      duplicate: () => duplicateInstance(id),
    }),
    [id, type, duplicateInstance],
  );

  const Component = WIDGET_COMPONENTS[type];

  if (!Component) return null;

  return (
    <WidgetActionsContext.Provider value={contextValue}>
      <WidgetSizeContext.Provider value={sizeValue}>
        <Component id={id} onRemove={onRemove} />
      </WidgetSizeContext.Provider>
    </WidgetActionsContext.Provider>
  );
});

export const WidgetGrid = React.memo(function WidgetGrid({
  instances,
  onRemoveInstance,
  arrangeMode = false,
  onExitArrangeMode,
}) {
  // No padding on this div: padding lives inside containerPadding on <Responsive> instead.
  // This makes offsetWidth === contentRect.width === window.innerWidth, so
  // measureWidth() and ResizeObserver both fire with the same value we seeded,
  // meaning setWidth() is called with an unchanged value and React skips all
  // post-mount re-renders. Without this, 2-3 forced re-renders caused the blink.
  //
  // debounceTimeout: when a window resize crosses a breakpoint, react-grid-layout
  // re-renders once per ResizeObserver firing *and* once more in its own
  // breakpoint-detection useEffect (new width + stale cols, then corrected cols).
  // During a fast resize that's a burst of transient layouts: widgets visibly
  // flash through wrong positions before settling (worst on frosted-glass cards
  // whose backdrop-filter re-rasterizes every frame). Debouncing the width update
  // coalesces the burst into a single width change → a single, imperceptible
  // relayout instead of a multi-frame glitch.
  const { width, containerRef } = useContainerWidth({
    initialWidth: globalThis.innerWidth ?? 1280,
    debounceTimeout: 120,
  });

  // Quantize the container width so column widths are always integer CSS pixels.
  // At fractional DPRs (e.g. 125% Windows scaling), a raw width like 1009.6px
  // gives col = 68.97px: GPU compositing then places text at sub-physical-pixel
  // positions causing persistent blur. Uses breakpoint-specific cols/margin/padding
  // so the snap is accurate at every viewport size, not just lg.
  const quantizedWidth = quantizeWidth(width);
  // Breakpoint is derived from the SAME width RGL receives (quantizedWidth), and
  // fed back as a controlled `breakpoint` + `key`. Without the key, RGL keeps
  // `cols` as internal state updated in a post-render effect, so a breakpoint
  // crossing renders once with stale cols (widgets flash to wrong/off-screen
  // positions) before the effect corrects it. Remounting on breakpoint change
  // makes RGL compute the correct cols + layout synchronously on mount → a single
  // clean swap instead of a multi-frame glitch.
  const currentBpSpec =
    BP_SPECS.find((s) => quantizedWidth >= s.minW) ?? BP_SPECS.at(-1);
  const currentBp = currentBpSpec.name;
  // Square cells: row height follows the column width (see gridMetrics).
  const metrics = gridMetrics(quantizedWidth, {
    cols: currentBpSpec.cols,
    margin: currentBpSpec.margin,
    padX: WIDGETGRID_X_MARGIN,
    bp: currentBp,
  });
  const rowHeight = ROW_HEIGHT;
  const typeById = useRef(new Map());
  const snapConstraints = useMemo(
    () => [
      createCellSnapConstraint(currentBp, (item) => REG_MAP[typeById.current.get(item.i)]?.size),
    ],
    [currentBp],
  );
  // Rows that fit in the window (minus the top bar and the grid's padding). This
  // is NOT the canvas limit any more: it only tells the layout resolver which
  // slots count as "on screen" when it has to pick a free spot for a new or
  // colliding widget. See `canvasRows` below for how far a widget can be moved.
  const visibleRows = Math.max(
    1,
    Math.floor(
      (globalThis.innerHeight - TOP_BAR_OFFSET - currentBpSpec.padding) /
        (rowHeight + currentBpSpec.margin),
    ),
  );
  const [layouts, setLayouts] = useState(loadLayouts);
  const [draggingId, setDraggingId] = useState(null);
  // The card being resized and the whole-cell size it is currently snapped to:
  // drives the size chip and lets its content re-flow live while dragging.
  const [resizing, setResizing] = useState(null);

  // Cross-tab and sync: dragging or removing a widget in another tab writes `widget_grid_layouts` to localStorage, firing a `storage`
  // event here. Apply the stored layout so both tabs stay in lockstep.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== LAYOUT_KEY) return;
      const next = loadLayouts();
      setLayouts((prev) => (layoutsEqual(prev, next) ? prev : next));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  typeById.current = useMemo(
    () => new Map((instances || []).map((i) => [i.id, i.type])),
    [instances],
  );

  // Widget-instance actions for the "⋯" menu (Duplicate).
  const duplicateInstance = useWidgetInstancesStore((s) => s.duplicateInstance);
  const restoreInstance = useWidgetInstancesStore((s) => s.restoreInstance);

  // Where a removed widget used to sit, per breakpoint, so Undo puts it back
  // exactly there. Consulted ONLY while an instance has no saved
  // geometry; once the layout is persisted again the saved item wins.
  const [restoredGeometry, setRestoredGeometry] = useState({});

  // Blend widgets into the background until hovered (Appearance → Widget Focus).
  const widgetDim = useSettingsStore((s) => s.widgetDim);
  // A tap leaves no lasting hover, so there a tapped card takes the focus and
  // stays clear until something else is tapped.
  const tapToClear = widgetDim && byTouch() ? { tabIndex: -1 } : null;
  const compactLayout = useSettingsStore((s) => s.layoutArrange) === "compact";

  // "Reset layout" removed the saved layout: load it again, so every widget
  // falls back to its config.js position and size.
  const layoutResetRequest = useUIStore((s) => s.layoutResetRequest);
  useEffect(() => {
    if (layoutResetRequest) setLayouts(loadLayouts());
  }, [layoutResetRequest]);

  // Build layout items for all breakpoints, then resolve each one into a
  // collision-free layout (freeLayout.js). Order of precedence per instance:
  //   1. saved geometry for that breakpoint
  //   2. config.js geometry: x/y as designed on a fresh install (nothing saved
  //      yet), otherwise `y: Infinity` so a widget added later takes the first
  //      free slot on screen instead of landing on top of, or below, the rest
  // Each item carries its widget's min/max (config.js `size`), so the resize
  // handles stop where the widget stops and a stale saved size is clamped into
  // range. Growing a card into a neighbour is fine because the resolver moves
  // the neighbour.
  const layoutItems = useMemo(() => {
    const configGeometry = (reg, bp) => {
      const p = bp === "lg" ? reg : reg.breakpoints?.[bp];
      return {
        x: p?.x ?? 0,
        y: p?.y ?? Infinity,
        w: p?.w ?? reg.w,
        h: p?.h ?? reg.h,
      };
    };

    const bpItems = (bp) => {
      const saved = layouts[bp] || [];
      const savedById = new Map(saved.map((l) => [l.i, l]));
      const hasSaved = saved.length > 0;
      const items = (instances || []).flatMap(({ id, type }) => {
        const reg = REG_MAP[type];
        if (!reg) return []; // unknown type: skip to avoid ghost grid cells
        const geo = configGeometry(reg, bp);
        const withLimits = (item) => (reg.size?.allowed ? applySize(item, bp, reg.size) : item);
        const savedItem = savedById.get(id);
        if (savedItem) return [withLimits(savedItem)];
        const back = restoredGeometry[id]?.[bp];
        if (back) return [withLimits({ i: id, ...back })];
        return [withLimits({ i: id, ...geo, y: hasSaved ? Infinity : geo.y })];
      });
      const resolved = resolveFreeLayout(items, RGL_COLS[bp], {
        // Only the live breakpoint is bound to the visible rows.
        maxRows: bp === currentBp ? visibleRows : Infinity,
      });
      // "Keep together": after every move or resize the cards slide together.
      // A board with nothing saved (fresh install, "Reset layout") starts tidy.
      return compactLayout || !hasSaved ? packLayout(resolved, RGL_COLS[bp]) : resolved;
    };

    return {
      lg: bpItems("lg"),
      md: bpItems("md"),
      sm: bpItems("sm"),
      xs: bpItems("xs"),
      xxs: bpItems("xxs"),
    };
  }, [instances, layouts, restoredGeometry, currentBp, visibleRows, compactLayout]);

  // Cells each widget occupies at the live breakpoint, for useWidgetSize().
  const cellsById = useMemo(() => {
    const map = new Map();
    for (const l of layoutItems[currentBp] || []) {
      const spec = REG_MAP[typeById.current.get(l.i)]?.size;
      if (spec) map.set(l.i, cellsOfItem(currentBp, spec, l));
    }
    if (resizing) map.set(resizing.id, { cols: resizing.cols, rows: resizing.rows });
    return map;
  }, [layoutItems, currentBp, resizing]);

  const layoutItemsRef = useRef(layoutItems);
  const currentBpRef = useRef(currentBp);
  currentBpRef.current = currentBp;
  const handleLayoutChange = useCallback((_current, allLayouts) => {
    // RGL 2.3.0 calls onLayoutChange only on meaningful changes (mount, drag
    // stop, resize stop, breakpoint/children change): never per drag pixel.
    // Persist the authoritative full layout here. Skip the write when the
    // stored string is already the same, so mounts and no-op calls stay quiet.
    const serialized = JSON.stringify(allLayouts);
    if (!layoutsEqual(loadLayouts(), allLayouts)) {
      localStorage.setItem(LAYOUT_KEY, serialized);
    }
    setLayouts((prev) => {
      const next = { ...prev, ...allLayouts };
      // Fast structural compare across all breakpoints: avoids re-rendering
      // (and returning a new object) when nothing actually changed, but keeps
      // every breakpoint's real changes.
      if (layoutsEqual(prev, next)) return prev;
      return next;
    });
  }, []);

  // A key press changes the layout from out here, and the grid may still report the
  // one from before it. Taking that report would undo the key and set the two off
  // chasing each other, so until the grid is there only its last word counts.
  const keyed = useRef(null);
  const keyedTimer = useRef(0);
  // The grid also reports layouts that are not the user's: its answer to one that
  // came in from another tab, which may be a step behind. Taking that back sets
  // two open tabs swapping layouts forever.
  const gesture = useRef(false);
  const handleGridLayout = useCallback((current, allLayouts) => {
    const own = gesture.current;
    gesture.current = false;
    if (!own && !sameItems(current, layoutItemsRef.current[currentBpRef.current])) return;
    if (keyed.current) {
      if (!sameItems(current, keyed.current)) return;
      keyed.current = null;
      document.activeElement?.closest(".react-grid-item")?.scrollIntoView({ block: "nearest" });
    }
    handleLayoutChange(current, allLayouts);
  }, [handleLayoutChange]);

  // Settings → General "Clean up": pack every card together once, at every
  // breakpoint, keeping the reading order. Held in a ref so the effect runs only
  // on a new request, not on every layout change.
  const layoutCleanupRequest = useUIStore((s) => s.layoutCleanupRequest);
  layoutItemsRef.current = layoutItems;
  useEffect(() => {
    if (!layoutCleanupRequest) return;
    // Once: a grid that mounts again must not repack over later moves.
    useUIStore.setState({ layoutCleanupRequest: 0 });
    const next = Object.fromEntries(
      BP_NAMES.map((bp) => [bp, packLayout(layoutItemsRef.current[bp], RGL_COLS[bp])]),
    );
    handleLayoutChange(null, next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutCleanupRequest]);

  // Remove, from the card's menu, with Undo. Snapshot where the card sits (the
  // resolved layout the user is looking at) and its place in the instance list.
  // Widget settings are not deleted by removeInstance, so Undo brings back the
  // same widget with the same settings in the same spot.
  const instancesRef = useRef(instances);
  instancesRef.current = instances;
  const handleRemove = useCallback((id) => {
    const index = (instancesRef.current || []).findIndex((i) => i.id === id);
    if (index === -1) return;
    const instance = instancesRef.current[index];

    const geometry = {};
    for (const bp of BP_NAMES) {
      const item = layoutItemsRef.current[bp]?.find((l) => l.i === id);
      if (item) geometry[bp] = { x: item.x, y: item.y, w: item.w, h: item.h };
    }
    setRestoredGeometry((prev) =>
      Object.fromEntries(Object.entries({ ...prev, [id]: geometry }).slice(-20)),
    );

    onRemoveInstance?.(id);
    snackbar(`${REG_MAP[instance.type]?.title ?? "Widget"} removed.`, {
      action: "Undo",
      onAction: () => restoreInstance(instance, index),
    });
  }, [onRemoveInstance, restoreInstance]);

  const handleDragStart = useCallback((_layout, oldItem) => {
    gripping.current = false; // a resize that never stopped
    keyed.current = null;
    setDraggingId(oldItem.i);
  }, []);

  // A grip that moves a card (top and left ones) is not a card in hand.
  const gripping = useRef(false);

  const handleResize = useCallback((_layout, _oldItem, newItem) => {
    gripping.current = true;
    keyed.current = null;
    if (!newItem) return;
    const spec = REG_MAP[typeById.current.get(newItem.i)]?.size;
    if (!spec) return;
    const { cols, rows } = cellsOfItem(currentBp, spec, newItem);
    setResizing((prev) =>
      prev && prev.id === newItem.i && prev.cols === cols && prev.rows === rows
        ? prev
        : { id: newItem.i, cols, rows },
    );
  }, [currentBp]);

  const handleResizeStop = useCallback(() => {
    gesture.current = true;
    gripping.current = false;
    setResizing(null);
  }, []);

  const handleDragStop = useCallback(() => {
    gesture.current = true;
    setDraggingId(null);
  }, []);

  // Safety net: if onDragStop doesn't fire (mouse released outside viewport), clear state
  useEffect(() => {
    const clear = () => setDraggingId(null);
    document.addEventListener("mouseup", clear);
    return () => document.removeEventListener("mouseup", clear);
  }, []);

  // Every card is resizable in arrange mode (hover shows its edge handles).
  const rglLayouts = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(layoutItems).map(([bp, items]) => [
          bp,
          items.map((l) => ({ ...l, isResizable: arrangeMode })),
        ]),
      ),
    [layoutItems, arrangeMode],
  );

  const isDragging = draggingId !== null;
  const showOverlay = isDragging || arrangeMode;

  // Only `enabled` varies with state: memoize the one non-constant config object.
  // No `handle`: in arrange mode the whole card drags.
  const resizeConfig = useMemo(
    () => ({
      enabled: arrangeMode,
      // No handles outside arrange mode: they would sit over the ⋯ button.
      handles: arrangeMode ? RESIZE_HANDLES : NO_HANDLES,
      handleComponent: renderResizeHandle,
    }),
    [arrangeMode],
  );

  const dragConfig = useMemo(
    () => ({ enabled: arrangeMode, cancel: DRAG_CANCEL }),
    [arrangeMode],
  );

  // The canvas grows with you. react-grid-layout clamps a drag to `maxRows - h`,
  // and clamping to the window height meant a widget could never be placed (or
  // dragged) below the first screen. Instead the limit is always "one screen
  // below your lowest widget": every drop that goes lower extends the canvas,
  // so you can keep going, but a stray drag still cannot fling a widget
  // somewhere unreachable.
  const canvasRows = useMemo(() => {
    const bottom = (layoutItems[currentBp] || []).reduce(
      (low, l) => Math.max(low, l.y + l.h),
      0,
    );
    return Math.max(visibleRows, bottom + visibleRows);
  }, [layoutItems, currentBp, visibleRows]);

  // Arrange mode without a pointer: the arrow keys move the card that has the
  // focus, with Shift they resize it.
  const [announced, setAnnounced] = useState("");
  const keySizeTimer = useRef(0);
  useEffect(() => () => {
    clearTimeout(keySizeTimer.current);
    clearTimeout(keyedTimer.current);
  }, []);
  const handleCardKey = (e, id) => {
    if (e.target !== e.currentTarget || !isArrowKey(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const layout = keyed.current ?? layoutItems[currentBp];
    const spec = REG_MAP[typeById.current.get(id)]?.size;
    const stepped = e.shiftKey
      ? resizeByKey(layout, id, e.key, { bp: currentBp, spec })
      : moveByKey(layout, id, e.key, { bp: currentBp, maxRows: canvasRows });
    const next = compactLayout ? packLayout(stepped, currentBpSpec.cols) : stepped;
    if (sameItems(next, layout)) {
      setAnnounced(ARRANGE.noRoom);
      return;
    }
    const item = next.find((l) => l.i === id);
    keyed.current = next;
    clearTimeout(keyedTimer.current);
    keyedTimer.current = setTimeout(() => { keyed.current = null; }, KEY_SETTLE_MS);
    handleLayoutChange(null, { ...layoutItems, [currentBp]: next });
    if (!e.shiftKey) {
      setAnnounced(ARRANGE.at(item.x / CELL_COLS + 1, item.y / ROWS_PER_CELL[currentBp] + 1));
      return;
    }
    const { cols, rows } = cellsOfItem(currentBp, spec, item);
    setAnnounced(ARRANGE.size(cols, rows));
    setResizing({ id, cols, rows });
    clearTimeout(keySizeTimer.current);
    keySizeTimer.current = setTimeout(() => setResizing(null), KEY_SIZE_MS);
  };

  // Free placement compactor. Rebuilt only when the canvas height changes; RGL
  // re-syncs the layout when its identity changes. It gets the CANVAS rows (not
  // the window rows) so a card dropped onto another one below the fold lands
  // next to it, not back at the top of the screen.
  const stacked = currentBp === "xxs" && byTouch();
  const freeCompactor = useMemo(
    () => (stacked ? createStackCompactor : createFreeCompactor)({
      maxRows: canvasRows,
      isResizing: () => gripping.current,
    }),
    [canvasRows, stacked],
  );

  // With a finger: hold to pick a card up, swipe to scroll (touchDrag.js).
  const [heldCard, setHeldCard] = useState(null);
  useEffect(() => {
    const root = containerRef.current;
    if (!arrangeMode || !root) return undefined;
    return holdToDrag(root, findScrollParent(root), (card) => setHeldCard(card?.dataset.widgetId ?? null));
  }, [arrangeMode, containerRef, currentBp]);

  // While arranging, show the empty runway below the lowest widget so the user
  // can scroll down into it. Outside arrange mode the canvas is exactly as tall
  // as its content (no phantom scroll). Same formula react-grid-layout uses.
  const runwayPx =
    canvasRows * (rowHeight + currentBpSpec.margin) -
    currentBpSpec.margin +
    currentBpSpec.padding * 2;

  // Edge auto-scroll: dragging a card within ~72px of the top or bottom of the
  // canvas scrolls it, so a widget can be carried below the fold in one go. The
  // last pointer position is re-fired after each scroll step so the drag
  // recomputes against the new scroll offset even when the pointer is still.
  useEffect(() => {
    if (!draggingId) return undefined;
    const scroller = findScrollParent(containerRef.current);
    if (!scroller) return undefined;
    const pointer = { x: 0, y: 0, seen: false };
    const onMove = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.seen = true;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    let raf = 0;
    const tick = () => {
      if (pointer.seen) {
        const box = scroller.getBoundingClientRect();
        let dy = 0;
        if (pointer.y > box.bottom - EDGE_SCROLL_ZONE) {
          dy = EDGE_SCROLL_MAX * Math.min(1, (pointer.y - (box.bottom - EDGE_SCROLL_ZONE)) / EDGE_SCROLL_ZONE);
        } else if (pointer.y < box.top + EDGE_SCROLL_ZONE) {
          dy = -EDGE_SCROLL_MAX * Math.min(1, (box.top + EDGE_SCROLL_ZONE - pointer.y) / EDGE_SCROLL_ZONE);
        }
        if (dy) {
          const before = scroller.scrollTop;
          scroller.scrollTop = before + Math.sign(dy) * Math.max(1, Math.round(Math.abs(dy)));
          // A finger that holds the card is told of the scroll by touchDrag.js.
          if (scroller.scrollTop !== before && heldCard === null) {
            document.dispatchEvent(
              new MouseEvent("mousemove", { clientX: pointer.x, clientY: pointer.y, bubbles: true }),
            );
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, [draggingId, heldCard, containerRef]);

  // Zero renderable widgets → show an empty-state hint instead of a blank page.
  const renderableCount = (instances || []).filter(
    ({ type }) => WIDGET_COMPONENTS[type],
  ).length;
  if (renderableCount === 0) {
    return (
      <div
        className="w-full h-full flex items-center justify-center"
        ref={containerRef}
        style={{ minHeight: 280 }}
      >
        <EmptyState
          icon={<PlusSquare size={18} />}
          title="Nothing here yet"
          text={`Pick what you want to see in the ${WIDGET_PLACE}.`}
          action={
            <PillButton onClick={() => useUIStore.getState().requestOpenCatalog()}>
              Open {WIDGET_PLACE}
            </PillButton>
          }
        />
      </div>
    );
  }

  // ── Mobile stack (< 480px, not in arrange mode) ────────────────────────────
  // react-grid-layout wraps every item in DraggableCore which registers a
  // non-passive touchstart listener unconditionally: even when isDraggable=false.
  // On phones, every widget fills the full width so every touch hits one of
  // these listeners, and the browser delays scroll while waiting for JS.
  // Below 480px (xxs breakpoint) we skip RGL entirely and render a plain
  // vertical stack so native touch-scroll works with zero friction.
  if (width < 480 && !arrangeMode) {
    const PAD = WIDGETGRID_X_MARGIN;
    const GAP = 6;
    const ROW_H = ROW_HEIGHT;
    // Sort by xxs y position so visual order matches what RGL would show.
    const savedXxs = (id) => (layouts.xxs || []).find((l) => l.i === id);
    const savedXxsY = (id) => savedXxs(id)?.y;
    const sorted = (instances || []).toSorted((a, b) => {
      const ay = savedXxsY(a.id) ?? REG_MAP[a.type]?.breakpoints?.xxs?.y ?? REG_MAP[a.type]?.y ?? 0;
      const by = savedXxsY(b.id) ?? REG_MAP[b.type]?.breakpoints?.xxs?.y ?? REG_MAP[b.type]?.y ?? 0;
      return ay - by;
    });
    return (
      <div className="w-full select-none" ref={containerRef} style={{ padding: PAD }}>
        {/* 8-column track = the xxs grid: a 1-cell widget (w 4) sits two per row,
             anything 2+ cells wide spans the full row. */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(8, 1fr)",
            gridAutoFlow: "row dense",
            gap: GAP,
          }}
        >
          {sorted.map(({ id, type }) => {
            const reg = REG_MAP[type];
            if (!WIDGET_COMPONENTS[type] || !reg) return null;
            const saved = savedXxs(id);
            const h = saved?.h ?? reg.breakpoints?.xxs?.h ?? reg.h;
            const w = Math.min(8, saved?.w ?? reg.breakpoints?.xxs?.w ?? 8);
            const height = h * ROW_H + (h - 1) * GAP;
            return (
              <div
                key={id}
                data-widget-type={type}
                {...tapToClear}
                className={widgetDim ? "widget-dim" : undefined}
                style={{ height, gridColumn: `span ${w}` }}
              >
                <ErrorBoundary fallback={(_error, reset) => <WidgetErrorFallback reset={reset} />}>
                  <WidgetCell
                    id={id}
                    type={type}
                    onRemoveInstance={handleRemove}
                    duplicateInstance={duplicateInstance}
                    cols={cellsById.get(id)?.cols}
                    rows={cellsById.get(id)?.rows}
                  />
                </ErrorBoundary>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full relative select-none"
      ref={containerRef}
      style={arrangeMode ? { minHeight: runwayPx } : undefined}
    >
      {/* Dot grid: visible while dragging or in arrange mode */}
      <div
        className="absolute inset-0 pointer-events-none drag-dot-overlay transition-opacity duration-200"
        style={{
          opacity: showOverlay ? 0.6 : 0,
          // One dot at every cell corner (the gutter crossing). The gradient puts its
          // dot at the tile centre, so the tile is offset by half a pitch.
          backgroundSize: `${metrics.pitchX}px ${metrics.pitchY}px`,
          backgroundPosition: `${(width - quantizedWidth) / 2 + WIDGETGRID_X_MARGIN - currentBpSpec.margin / 2 - metrics.pitchX / 2}px ${currentBpSpec.padding - currentBpSpec.margin / 2 - metrics.pitchY / 2}px`,
        }}
      />
      {/* Center the quantized grid so any underflow from integer column-width
           snapping is split evenly across both sides instead of all landing on the right. */}
      <div style={{ width: quantizedWidth, margin: "0 auto" }}>
        <Responsive
          key={currentBp}
          className="layout"
          layouts={rglLayouts}
          width={quantizedWidth}
          breakpoint={currentBp}
          breakpoints={RGL_BREAKPOINTS}
          cols={RGL_COLS}
          rowHeight={rowHeight}
          maxRows={canvasRows}
          // react-grid-layout 2.3.0 moved the flat props into composable config
          // objects. The old `isDraggable` / `draggableHandle` / `useCSSTransforms`
          // props are silently ignored: which previously left drag enabled at all
          // times (widgets rearrangeable without entering arrange mode).
          dragConfig={dragConfig}
          resizeConfig={resizeConfig}
          constraints={snapConstraints}
          // Free placement, no gravity, never overlapping: the compactor resolves
          // every layout pass (mount, breakpoint change, each drag event) to the
          // nearest free cells, and RGL draws the drag placeholder from that
          // result, so the ghost always shows the real landing spot.
          compactor={freeCompactor}
          positionStrategy={absoluteStrategy}
          margin={RGL_MARGIN}
          containerPadding={RGL_PADDING}
          onLayoutChange={handleGridLayout}
          onDragStart={handleDragStart}
          onDragStop={handleDragStop}
          onResize={handleResize}
          onResizeStop={handleResizeStop}
        >
          {(instances || []).map(({ id, type }) => {
            if (!WIDGET_COMPONENTS[type]) return null;
            const { cols, rows } = cellsById.get(id) ?? {};
            return (
              <div
                key={id}
                data-widget-type={type}
                data-widget-id={id}
                {...tapToClear}
                className={`group relative w-full h-full ${widgetDim ? "widget-dim" : ""} ${arrangeMode ? "widget-arranging" : ""} ${resizing?.id === id ? "widget-resizing" : ""} ${heldCard === id ? "widget-held" : ""}`}
                {...(arrangeMode && {
                  tabIndex: 0,
                  role: "group",
                  "aria-label": `${REG_MAP[type]?.title ?? "Widget"}, ${ARRANGE.size(cols, rows)}`,
                  "aria-describedby": "um-arrange-keys",
                  onKeyDown: (e) => handleCardKey(e, id),
                })}
              >
                {resizing?.id === id && (
                  <span className="um-resize-chip" aria-hidden="true">
                    {resizing.cols} x {resizing.rows}
                  </span>
                )}
                {/* Intercept mousedown so widget content receives clicks without triggering rgl drag.
                     pointer-events:none in arrange mode lets the card itself take the drag and
                     keeps options/menus from opening. */}
                <div
                  role="none"
                  className="h-full w-full"
                  style={{ pointerEvents: arrangeMode ? "none" : undefined }}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <ErrorBoundary fallback={(_error, reset) => <WidgetErrorFallback reset={reset} />}>
                    <WidgetCell
                      id={id}
                      type={type}
                      onRemoveInstance={handleRemove}
                      duplicateInstance={duplicateInstance}
                      cols={cols}
                      rows={rows}
                    />
                  </ErrorBoundary>
                </div>
              </div>
            );
          })}
        </Responsive>
      </div>
      {arrangeMode && (
        <>
          <p id="um-arrange-keys" className="um-sr-only">{ARRANGE.keys}</p>
          <p className="um-sr-only" role="status">{announced}</p>
        </>
      )}
    </div>
  );
});
