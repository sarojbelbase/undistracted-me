import { Grid3x3GapFill, PlusSquare, XLg, ArrowsFullscreen } from "../icons";
import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { Responsive, useContainerWidth } from "react-grid-layout";
import "react-grid-layout/css/styles.css";


import { WIDGET_REGISTRY } from "./index";
import { WIDGET_COMPONENTS } from "./components";
import { STORAGE_KEYS } from "../constants/storageKeys";
import { useWidgetInstancesStore } from "../store/useWidgetInstancesStore";
import { useSettingsStore } from "../store";
import { useUIStore } from "../store/useUIStore";
import { useActiveProfile } from "../profiles/activeProfile";
import { useProfilesStore } from "../profiles/useProfilesStore";
import { subscribe, PROFILE_EVENTS } from "../profiles/events";
import { APPLY_SOURCES } from "../profiles/applier";
import {
  hasWidgetOverrides,
  resolveVisible,
  resolveLayouts,
  toProfileLayouts,
} from "../profiles/layoutOverlay";
import { WidgetActionsContext } from "./WidgetActionsContext";
import { createFreeCompactor, resolveFreeLayout, packLayout } from "./freeLayout";
import { applySize, cellsOfItem, tierFor, createCellSnapConstraint, gridMetrics, ROW_HEIGHT } from "./sizeScale";
import { WidgetSizeContext } from "./WidgetSizeContext";
import { ErrorBoundary, WidgetErrorFallback } from "../components/ui/ErrorBoundary";
import { EmptyState } from "../components/ui/EmptyState";
import { PillButton } from "../components/ui/PillButton";
import { snackbar } from "../components/ui/Snackbar";
import { ProfileSwitcher } from "../components/ProfileSwitcher";
import { Button } from '../components/ui/Button';

const LAYOUT_KEY = STORAGE_KEYS.WIDGET_LAYOUT;

// Profile-switch card transition (P2-03): cap the stagger at the first
// SWITCH_STAGGER_COUNT widgets so a large grid does not cascade forever; every
// widget beyond that animates together. SWITCH_STAGGER_MS is the per-step delay.
const SWITCH_STAGGER_COUNT = 8;
const SWITCH_STAGGER_MS = 25;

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

const BP_NAMES = BP_SPECS.map((s) => s.name);

// Stable RGL config objects: hoisted so their identity doesn't change on every
// WidgetGrid render (RGL memoizes internally on these references). Placement is
// free (no gravity) but never overlapping: see ./freeLayout.js for the
// compactor. `scale: 1` is the required PositionStrategy field the absolute
// strategy defaults in practice.
// Resizing happens in resize mode: arrange mode, then the resize badge on one
// card. Only that card gets handles, and they are its four edges (a frame with a
// grip at each edge, like a phone home screen); see .um-resize-handle.
const RESIZE_HANDLES = ["n", "s", "e", "w"];
const NO_HANDLES = [];
const renderResizeHandle = (axis, ref) => (
  <span
    ref={ref}
    className={`um-resize-handle um-resize-handle--${axis}`}
    aria-hidden="true"
    onMouseDown={(e) => e.stopPropagation()}
  />
);
// In arrange mode the whole card is the drag surface; only the remove badge is
// excluded so clicking it never starts a drag.
const DRAG_CANCEL = ".widget-remove, .widget-resize-badge, .um-resize-handle";
const ABSOLUTE_POSITION_STRATEGY = { type: "absolute", scale: 1 };

// Structural equality across every breakpoint's layout items (i, x, y, w, h).
// Must compare ALL breakpoints: not just lg: because a drag at md/sm/xs/xxs
// only mutates that breakpoint's array; an lg-only compare would treat the
// change as "unchanged", discard it and the layout would revert on reload.
function layoutsEqual(a, b) {
  for (const bp of BP_NAMES) {
    const la = a[bp] || [];
    const lb = b[bp] || [];
    if (la.length !== lb.length) return false;
    for (let i = 0; i < la.length; i++) {
      const x = la[i];
      const y = lb[i];
      if (!y || x.i !== y.i || x.x !== y.x || x.y !== y.y || x.w !== y.w || x.h !== y.h) {
        return false;
      }
    }
  }
  return true;
}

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

const loadLayouts = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "null");
    if (saved && typeof saved === "object" && !Array.isArray(saved))
      return saved;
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

  // Cross-tab sync: dragging a widget (or removing one in arrange mode) in
  // another tab writes `widget_grid_layouts` to localStorage, firing a `storage`
  // event here. Reload so both tabs stay in lockstep without a full page reload.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== LAYOUT_KEY) return;
      setLayouts(loadLayouts());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // ── Profile switch card transition (P2-03) ──────────────────────────────────
  // `switchSeq` increments on each user-initiated profile switch (manual or
  // Undo restore). It drives a staggered fade + scale on the visible cards. The
  // two keyframe names alternate each switch so a reused DOM node replays the
  // animation (a re-applied class alone would not). `switchSeq` starts at 0 so
  // the cards never animate on first mount, only on an actual switch.
  const [switchSeq, setSwitchSeq] = useState(0);

  useEffect(() => {
    return subscribe(PROFILE_EVENTS.CHANGED, ({ source }) => {
      // Schedule and MCP (AI) switches change the profile silently in the
      // background and must not animate the canvas.
      if (source !== APPLY_SOURCES.MANUAL && source !== APPLY_SOURCES.RESTORE) {
        return;
      }
      setSwitchSeq((n) => n + 1);
    });
  }, []);

  const switchAnimClass =
    switchSeq === 0
      ? null
      : `um-widget-card-switch--${switchSeq % 2 === 1 ? "a" : "b"}`;

  // Active profile widget overlay (P1-05). Instances stay shared: the profile
  // only filters visibility and overlays per-instance geometry on top of the
  // global saved layout. The Default profile (no overrides) resolves to the full
  // instance list and the global layout, so existing behaviour is unchanged.
  const profile = useActiveProfile();
  const profileWidgets = profile?.widgets;
  const hasProfileLayoutOverrides = useMemo(
    () => hasWidgetOverrides(profileWidgets),
    [profileWidgets],
  );
  const visibleInstances = useMemo(
    () => resolveVisible(instances, profileWidgets),
    [instances, profileWidgets],
  );
  typeById.current = useMemo(
    () => new Map((visibleInstances || []).map((i) => [i.id, i.type])),
    [visibleInstances],
  );
  const overlaidLayouts = useMemo(
    () => resolveLayouts(instances, layouts, profileWidgets),
    [instances, layouts, profileWidgets],
  );

  // P2-04: while arranging a non-Default profile, layout edits persist to that
  // profile's `widgets.layouts` (never the global layout). The Default profile
  // (or a profile without overrides, outside arrange mode) keeps the existing
  // global-layout write path below.
  const setProfileLayout = useProfilesStore((s) => s.setProfileLayout);
  const isArrangingProfile = arrangeMode && !!profile && !profile.isDefault;

  // Widget-instance actions for the "⋯" menu (Duplicate).
  const duplicateInstance = useWidgetInstancesStore((s) => s.duplicateInstance);
  const restoreInstance = useWidgetInstancesStore((s) => s.restoreInstance);

  // Where a widget removed in arrange mode used to sit, per breakpoint, so Undo
  // puts it back exactly there. Consulted ONLY while an instance has no saved
  // geometry; once the layout is persisted again the saved item wins.
  const [restoredGeometry, setRestoredGeometry] = useState({});

  // Blend widgets into the background until hovered (Appearance → Widget Focus).
  const widgetDim = useSettingsStore((s) => s.widgetDim);
  const resizeTargetId = useUIStore((s) => s.resizeTargetId);
  const setResizeTarget = useUIStore((s) => s.setResizeTarget);
  const compactLayout = useSettingsStore((s) => s.layoutArrange) === "compact";

  // Settings → General "Reset layout": clears the saved layout back to defaults.
  const layoutResetRequest = useUIStore((s) => s.layoutResetRequest);
  useEffect(() => {
    if (!layoutResetRequest) return;
    // Drop the persisted layout so the next mount (and this render) falls back
    // to each widget's config.js default position/size.
    localStorage.removeItem(LAYOUT_KEY);
    setLayouts({});
  }, [layoutResetRequest]);

  // Build layout items for all breakpoints, then resolve each one into a
  // collision-free layout (freeLayout.js). Order of precedence per instance:
  //   1. saved / profile-overlaid geometry for that breakpoint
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
      const saved = overlaidLayouts[bp] || [];
      const savedById = new Map(saved.map((l) => [l.i, l]));
      const hasSaved = saved.length > 0;
      const items = (visibleInstances || []).flatMap(({ id, type }) => {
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
      return compactLayout ? packLayout(resolved, RGL_COLS[bp]) : resolved;
    };

    return {
      lg: bpItems("lg"),
      md: bpItems("md"),
      sm: bpItems("sm"),
      xs: bpItems("xs"),
      xxs: bpItems("xxs"),
    };
  }, [visibleInstances, overlaidLayouts, restoredGeometry, currentBp, visibleRows, compactLayout]);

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

  const handleLayoutChange = useCallback((current, allLayouts) => {
    // P2-04: while arranging a non-Default profile, persist the full geometry
    // to that profile instead of the global layout. This closes the gap where a
    // profile with widget overrides previously dropped drag/resize changes.
    if (isArrangingProfile) {
      setProfileLayout(profile.id, toProfileLayouts(allLayouts));
      return;
    }
    // A non-Default profile with overrides, outside arrange mode, renders its
    // filtered and overlaid layout. Persisting it here would bake profile
    // geometry into the global layout and drop hidden widgets, so skip the
    // global write.
    if (hasProfileLayoutOverrides) return;
    // RGL 2.3.0 calls onLayoutChange only on meaningful changes (mount, drag
    // stop, resize stop, breakpoint/children change): never per drag pixel.
    // Persist the authoritative full layout here; the previous onDragStop write
    // fired before RGL committed the final layout, saving stale/empty positions
    // (drag positions were silently lost on reload).
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(allLayouts));
    setLayouts((prev) => {
      const next = { ...prev, ...allLayouts };
      // Fast structural compare across all breakpoints: avoids re-rendering
      // (and returning a new object) when nothing actually changed, but keeps
      // every breakpoint's real changes.
      if (layoutsEqual(prev, next)) return prev;
      return next;
    });
  }, [isArrangingProfile, hasProfileLayoutOverrides, profile, setProfileLayout]);

  // Settings → General "Clean up": pack every card together once, at every
  // breakpoint, keeping the reading order. Held in a ref so the effect runs only
  // on a new request, not on every layout change.
  const layoutCleanupRequest = useUIStore((s) => s.layoutCleanupRequest);
  const layoutItemsRef = useRef(layoutItems);
  layoutItemsRef.current = layoutItems;
  useEffect(() => {
    if (!layoutCleanupRequest) return;
    const next = Object.fromEntries(
      BP_NAMES.map((bp) => [bp, packLayout(layoutItemsRef.current[bp], RGL_COLS[bp])]),
    );
    if (profile && !profile.isDefault && hasProfileLayoutOverrides) {
      setProfileLayout(profile.id, toProfileLayouts(next));
      return;
    }
    handleLayoutChange(null, next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutCleanupRequest]);

  // Arrange-mode remove, with Undo. Snapshot where the card sits (the resolved
  // layout the user is looking at) and its place in the instance list, remove
  // it, and offer Undo. Widget settings are not deleted by removeInstance, so
  // Undo brings back the same widget with the same settings in the same spot.
  const handleArrangeRemove = useCallback((id) => {
    const index = (instances || []).findIndex((i) => i.id === id);
    if (index === -1) return;
    const instance = instances[index];

    const geometry = {};
    for (const spec of BP_SPECS) {
      const item = layoutItems[spec.name]?.find((l) => l.i === id);
      if (item) geometry[spec.name] = { x: item.x, y: item.y, w: item.w, h: item.h };
    }
    setRestoredGeometry((prev) =>
      Object.fromEntries(Object.entries({ ...prev, [id]: geometry }).slice(-20)),
    );

    onRemoveInstance?.(id);
    snackbar(`${REG_MAP[instance.type]?.title ?? "Widget"} removed.`, {
      action: "Undo",
      onAction: () => restoreInstance(instance, index),
    });
  }, [instances, layoutItems, onRemoveInstance, restoreInstance]);

  const handleDragStart = useCallback((_layout, oldItem) => {
    setDraggingId(oldItem.i);
  }, []);

  const handleResize = useCallback((_layout, _oldItem, newItem) => {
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

  const handleResizeStop = useCallback(() => setResizing(null), []);

  const handleDragStop = useCallback(() => {
    setDraggingId(null);
  }, []);

  // Safety net: if onDragStop doesn't fire (mouse released outside viewport), clear state
  useEffect(() => {
    const clear = () => setDraggingId(null);
    document.addEventListener("mouseup", clear);
    return () => document.removeEventListener("mouseup", clear);
  }, []);

  // A press anywhere outside the card in resize mode ends resize mode (the card
  // goes back to plain arrange mode).
  useEffect(() => {
    if (!resizeTargetId) return undefined;
    const onDown = (e) => {
      const own = e.target.closest?.(`[data-widget-id="${resizeTargetId}"]`);
      if (!own) setResizeTarget(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [resizeTargetId, setResizeTarget]);

  // Only the card in resize mode is resizable; everything else just drags.
  const rglLayouts = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(layoutItems).map(([bp, items]) => [
          bp,
          items.map((l) => ({ ...l, isResizable: arrangeMode && l.i === resizeTargetId })),
        ]),
      ),
    [layoutItems, arrangeMode, resizeTargetId],
  );

  const isDragging = draggingId !== null;
  const showOverlay = isDragging || arrangeMode;

  // Only `enabled` varies with state: memoize the one non-constant config object.
  // No `handle`: in arrange mode the whole card drags.
  const resizeConfig = useMemo(
    () => ({
      enabled: arrangeMode && !!resizeTargetId,
      // No handles outside resize mode: they would sit over the ⋯ button.
      handles: arrangeMode && resizeTargetId ? RESIZE_HANDLES : NO_HANDLES,
      handleComponent: renderResizeHandle,
    }),
    [arrangeMode, resizeTargetId],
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

  // Free placement compactor. Rebuilt only when the canvas height changes; RGL
  // re-syncs the layout when its identity changes. It gets the CANVAS rows (not
  // the window rows) so a card dropped onto another one below the fold lands
  // next to it, not back at the top of the screen.
  const freeCompactor = useMemo(() => createFreeCompactor({ maxRows: canvasRows }), [canvasRows]);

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
          if (scroller.scrollTop !== before) {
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
  }, [draggingId, containerRef]);

  // P2-09: the empty-canvas "Switch profile" action opens the shared switcher.
  // PillButton forwards no ref, so anchor the popover from a wrapping span.
  const switchBtnRef = useRef(null);
  const [switchAnchor, setSwitchAnchor] = useState(null);

  // Zero renderable widgets → show an empty-state hint instead of a blank page.
  const renderableCount = (visibleInstances || []).filter(
    ({ type }) => WIDGET_COMPONENTS[type],
  ).length;
  if (renderableCount === 0) {
    // Distinguish a profile that hides every widget from a genuinely empty
    // canvas: only the former offers "Switch profile".
    const openSwitcher = () => {
      setSwitchAnchor(switchBtnRef.current?.getBoundingClientRect() ?? null);
    };
    return (
      <div
        className="w-full h-full flex items-center justify-center"
        ref={containerRef}
        style={{ minHeight: 280 }}
      >
        {hasProfileLayoutOverrides ? (
          <EmptyState
            icon={<Grid3x3GapFill size={18} />}
            title="No widgets in this profile"
            text="This profile hides every widget. Switch to another profile or add widgets back."
            action={
              <span ref={switchBtnRef} className="inline-flex">
                <PillButton onClick={openSwitcher}>Switch profile</PillButton>
              </span>
            }
          />
        ) : (
          <EmptyState
            icon={<PlusSquare size={18} />}
            title="Your canvas is empty"
            text="Add widgets from the Widgets button in the top-right corner."
            action={
              <PillButton onClick={() => useUIStore.getState().requestOpenCatalog()}>
                Add widgets
              </PillButton>
            }
          />
        )}
        {switchAnchor && (
          <ProfileSwitcher
            anchor={switchAnchor}
            onClose={() => setSwitchAnchor(null)}
          />
        )}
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
    const savedXxs = (id) => (overlaidLayouts.xxs || []).find((l) => l.i === id);
    const savedXxsY = (id) => savedXxs(id)?.y;
    const sorted = (visibleInstances || []).toSorted((a, b) => {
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
          {sorted.map(({ id, type }, index) => {
            const reg = REG_MAP[type];
            if (!WIDGET_COMPONENTS[type] || !reg) return null;
            const saved = savedXxs(id);
            const h = saved?.h ?? reg.breakpoints?.xxs?.h ?? reg.h;
            const w = Math.min(8, saved?.w ?? reg.breakpoints?.xxs?.w ?? 8);
            const height = h * ROW_H + (h - 1) * GAP;
            const animDelay = switchAnimClass
              ? `${Math.min(index, SWITCH_STAGGER_COUNT - 1) * SWITCH_STAGGER_MS}ms`
              : null;
            return (
              <div
                key={id}
                data-widget-type={type}
                className={[widgetDim ? "widget-dim" : null, switchAnimClass]
                  .filter(Boolean)
                  .join(" ") || undefined}
                style={{ height, gridColumn: `span ${w}`, ...(animDelay ? { animationDelay: animDelay } : {}) }}
              >
                <ErrorBoundary fallback={(_error, reset) => <WidgetErrorFallback reset={reset} />}>
                  <WidgetCell
                    id={id}
                    type={type}
                    onRemoveInstance={onRemoveInstance}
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
          positionStrategy={ABSOLUTE_POSITION_STRATEGY}
          margin={RGL_MARGIN}
          containerPadding={RGL_PADDING}
          onLayoutChange={handleLayoutChange}
          onDragStart={handleDragStart}
          onDragStop={handleDragStop}
          onResize={handleResize}
          onResizeStop={handleResizeStop}
        >
          {(visibleInstances || []).map(({ id, type }, index) => {
            if (!WIDGET_COMPONENTS[type]) return null;
            const animDelay = switchAnimClass
              ? `${Math.min(index, SWITCH_STAGGER_COUNT - 1) * SWITCH_STAGGER_MS}ms`
              : null;
            return (
              <div
                key={id}
                data-widget-type={type}
                data-widget-id={id}
                className={`group relative w-full h-full ${widgetDim ? "widget-dim" : ""} ${arrangeMode ? "widget-arranging" : ""} ${switchAnimClass || ""}`}
                style={{
                  touchAction: arrangeMode ? "none" : "pan-y",
                  ...(animDelay ? { animationDelay: animDelay } : {}),
                }}
              >
                {/* Arrange mode: the whole card drags; the only action is remove. The
                     badge sits OUTSIDE the pointer-events:none wrapper below so it
                     stays clickable, and swallows pointer-down so it never starts a drag. */}
                {arrangeMode && resizeTargetId !== id && (
                  <>
                    <Button variant="bare"
                      type="button"
                      className="widget-remove"
                      aria-label={`Remove ${REG_MAP[type]?.title ?? "widget"}`}
                      onMouseDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      onClick={() => handleArrangeRemove(id)}
                    >
                      <XLg size={9} />
                    </Button>
                    <Button variant="bare"
                      type="button"
                      className="widget-resize-badge"
                      aria-label={`Resize ${REG_MAP[type]?.title ?? "widget"}`}
                      onMouseDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      onClick={() => setResizeTarget(id)}
                    >
                      <ArrowsFullscreen size={10} />
                    </Button>
                  </>
                )}
                {arrangeMode && resizeTargetId === id && <span className="um-resize-frame" aria-hidden="true" />}
                {resizing?.id === id && (
                  <span className="um-resize-chip" role="status">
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
                      onRemoveInstance={onRemoveInstance}
                      duplicateInstance={duplicateInstance}
                    cols={cellsById.get(id)?.cols}
                      rows={cellsById.get(id)?.rows}
                    />
                  </ErrorBoundary>
                </div>
              </div>
            );
          })}
        </Responsive>
      </div>
    </div>
  );
});
