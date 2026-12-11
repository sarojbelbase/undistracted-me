/**
 * RSS News Widget
 *
 * Two presentation modes:
 *  • Spotlight – full-bleed cinematic card, one story at a time, auto-advances every 20 s.
 *                Swipe left/right (or drag) to navigate manually.
 *                Image feeds: dark-scrim overlay, white typography.
 *                No-image feeds: rich accent-gradient background, white typography.
 *
 *  • Digest   – compact numbered headline list, scrollable, accent left-bar on hover.
 */

import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from "react";
import { useWidgetSize } from "../WidgetSizeContext";
import { GlanceTile } from "../../components/ui/GlanceTile";
import { BaseWidget } from "../BaseWidget";
import { useWidgetSettings } from "../useWidgetSettings";
import { useRssMulti } from "./useRssMulti";
import { Settings } from "./Settings";
import { relativeTime, PRESET_FEEDS, DEFAULT_ACTIVE_IDS } from "./utils";
import { AUTO_ADVANCE_MS } from "./constants";
import { WIDGET_SETTINGS_DEFAULTS } from "../../constants/defaults.js";
import { useAgeLabel } from "../../hooks/useAgeLabel";
import { useSwipeToNavigate } from "../../hooks/useSwipeToNavigate";
import { ExpressiveTitle } from "../../utilities/expressifyText.jsx";
import { Broadcast, Rss, PauseFill, PlayFill } from '../../icons';
import { RefreshIcon } from '../../assets/svg/RefreshIcon';
import { ChevronLeftIcon } from '../../assets/svg/ChevronLeftIcon';
import { ChevronRightIcon } from '../../assets/svg/ChevronRightIcon';
import { Divider } from '../../components/ui/Divider';
import { BaseSettingsModal } from "../BaseSettingsModal";
import { EmptyFace } from "../weather/EmptyFace";

// ─── Skeleton ─────────────────────────────────────────────────────────────────

const Bone = ({ w, h = "0.6875rem" }) => (
  <div
    className="rss-bone animate-pulse"
    style={{ width: w, height: h }}
  />
);

const SkeletonRow = ({ isLast = false }) => (
  <div className={`rss-skeleton-row${isLast ? " rss-skeleton-row--last" : ""}`}>
    <div className="rss-skeleton-row__lines">
      <Bone w="91%" h="0.72rem" />
      <Bone w="65%" h="0.72rem" />
    </div>
    <div className="rss-skeleton-row__meta">
      <Bone w="5rem" h="0.5rem" />
    </div>
  </div>
);

// ─── Brief mode: headline row ────────────────────────────────────────────────

const HeadlineRow = ({ item, isLast = false, fill = false }) => {
  const time = item.isoDate ? relativeTime(item.isoDate) : "";

  return (
    <button
      type="button"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={() => { if (item.link && /^https?:\/\//.test(item.link)) window.open(item.link, "_blank", "noopener"); }}
      className={`rss-headline-row${isLast ? " rss-headline-row--last" : ""}`}
      style={{
        // Equal-height rows that always fit whole: the caller picks the count.
        ...(fill ? { flex: "1 1 0", minHeight: 0, alignItems: "center", overflow: "hidden", paddingTop: 6, paddingBottom: 6 } : null),
        borderBottomColor: "var(--w-divider)",
      }}
    >
      <div className="rss-headline-row__body">
        {/* Source · time */}
        {(item.source || time) && (
          <div className="rss-headline-row__meta">
            {item.source && (
              <span className="rss-headline-row__source">
                {item.source}
              </span>
            )}
            {item.source && time && (
              <span className="rss-headline-row__dot">·</span>
            )}
            {time && (
              <span className="rss-headline-row__time">
                {time}
              </span>
            )}
          </div>
        )}
        {/* Title */}
        <p className="rss-headline-row__title">
          {item.title}
        </p>
      </div>
    </button>
  );
};

// ─── Marquee mode: single full-bleed story card ──────────────────────────────

const MarqueeCard = ({ item, index, total, direction, onRefresh, isLoading, onPrev, onNext, paused, onTogglePause, onHoverChange, compact = false }) => {
  const [navHovered, setNavHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const time = item?.isoDate ? relativeTime(item.isoDate) : "";

  // Report hover/focus state to the parent so the auto-advance timer pauses
  // while the user is reading or interacting with the card (WCAG 2.2.2).
  const interacting = navHovered || focused;
  useEffect(() => {
    onHoverChange(interacting);
  }, [interacting, onHoverChange]);

  // Measure actual card pixel dimensions for the layout engine.
  const cardRef = useRef(null);
  const [area, setArea] = useState({ w: 262, h: 160 });
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      // Reserve: padding (10+14=24) + source-row (~22) + top-gap (5) + nav-row (~26) + safety (5) = ~82
      // The +5 top-gap matches the paddingTop on the title block below.
      // Compact (2x1) has no nav row: reserve ~48 instead.
      const reserve = compact ? 48 : 82;
      setArea({ w: Math.max(100, width - 24), h: Math.max(compact ? 30 : 60, height - reserve) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [compact]);

  // ── Source pill overflow ──────────────────────────────────────────────────
  // The pill is capped at a share of the row. If the feed label is longer than
  // that, it ellipsizes at rest and marquees its full text on hover/focus -
  // never pushing the refresh button or timestamp out of the row.
  const pillRef = useRef(null);
  const pillTextRef = useRef(null);
  const [pillShift, setPillShift] = useState(0);
  useLayoutEffect(() => {
    const pill = pillRef.current;
    const text = pillTextRef.current;
    if (!pill || !text) {
      setPillShift(0);
      return;
    }
    const measure = () => {
      const shift = text.scrollWidth - text.clientWidth;
      setPillShift(shift > 1 ? shift : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(pill);
    return () => ro.disconnect();
  }, [item?.source]);

  // ── Gesture (drag to navigate) ────────────────────────────────────────────
  const { dragX, releasing, handlers } = useSwipeToNavigate({ onNext, onPrev });

  if (!item) return null;

  // Direction-aware text drift: background stays static, only text animates
  const textAnim = direction === "prev" ? "rss-text-in-prev" : "rss-text-in-next";

  return (
    <article
      ref={cardRef}
      className="absolute inset-0 select-none rss-marquee"
      style={{
        transform: dragX ? `translateX(${dragX}px) rotate(${dragX * 0.01}deg)` : "none",
        transition: releasing ? "transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)" : "none",
      }}
      onPointerDown={handlers.onPointerDown}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onMouseEnter={() => setNavHovered(true)}
      onMouseLeave={() => setNavHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={() => setFocused(false)}
      aria-label={item.title}
    >
      {/* ── Rich gradient background (text-only, no images) ──────────────── */}
      <div className="rss-marquee-bg">
        {/* Deep ink base */}
        <div className="rss-marquee-bg__ink" />
        {/* Editorial highlight: top-left warm glow */}
        <div className="rss-marquee-bg__glow" />
        {/* Accent color pulse: driven by CSS var (theme-aware) */}
        <div className="rss-marquee-bg__accent" />
      </div>

      {/* ── Full-height flex column: source/time top · title fills below ── */}
      <div className="rss-marquee__content">

        {/* Top row: source pill · [refresh] · time */}
        <div
          className="rss-marquee__top-row"
          style={{ animation: `${textAnim} 0.3s ease-out both` }}
        >
          {item.source && (
            <span
              ref={pillRef}
              className={`rss-marquee__source-pill${pillShift > 0 ? " rss-marquee__source-pill--scroll" : ""}`}
              style={{
                "--rss-source-shift": `${pillShift}px`,
                "--rss-source-dur": `${Math.max(4, pillShift / 18)}s`,
              }}
              title={item.source}
              tabIndex={pillShift > 0 ? 0 : undefined}
              aria-label={item.source}
            >
              <span ref={pillTextRef} className="rss-marquee__source-pill-text">
                {item.source}
              </span>
            </span>
          )}

          {/* Spacer */}
          <div className="rss-marquee__spacer" />

          {/* Refresh button (not on the 2x1 strip: no room) */}
          {!compact && <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); onRefresh(); }}
            aria-label="Refresh feed"
            className="rss-marquee__refresh-btn"
          >
            <RefreshIcon size={10} spinning={isLoading} />
          </button>}

          {/* Timestamp */}
          {time && (
            <span className="rss-marquee__time">{time}</span>
          )}
        </div>

        {/* Title block: fills the remaining space, title anchored top, nav pinned bottom */}
        <div
          className="rss-marquee__title-block"
          style={{ animation: `${textAnim} 0.35s 0.06s ease-out both` }}
        >
          <ExpressiveTitle
            title={item.title || ""}
            areaWidth={area.w}
            areaHeight={area.h}
            marginBottom={total > 1 && !compact ? 4 : 0}
            bodyColor="#e4e4e4ff"
            onClick={(e) => { e.stopPropagation(); if (item.link && /^https?:\/\//.test(item.link)) window.open(item.link, "_blank", "noopener"); }}
          />

          {/* ── Dot nav + arrow buttons row: pinned to bottom via margin-top:auto ── */}
          {total > 1 && !compact && (
            <div
              className="rss-marquee__nav-row"
              onClick={(e) => e.stopPropagation()}
              role="toolbar"
              aria-label={`Story ${index + 1} of ${total}`}
            >
              {/* ← Prev */}
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => { e.stopPropagation(); onPrev(); }}
                aria-label="Previous story"
                style={{
                  width: 26, height: 26, borderRadius: "50%", flexShrink: 0,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: "rgba(255,255,255,0.1)",
                  backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  cursor: "pointer", color: "#fff",
                  // Reveal on hover OR keyboard focus (opacity:0 alone would leave
                  // an invisible-but-focusable control in the tab order).
                  opacity: navHovered || focused ? 1 : 0,
                  transition: "opacity 0.25s ease, background 0.15s",
                  pointerEvents: navHovered || focused ? "auto" : "none",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.2)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.1)"; }}
              >
                <ChevronLeftIcon size={11} color="white" />
              </button>

              {/* ── Smooth sliding dot indicator ──
                   All background dots are uniform and static.
                   A single white circle slides via translateX: one animation,
                   Material You easing, GPU-composited, zero jank. */}
              {(() => {
                const DOT = 4;      // background dot diameter
                const IND = 6;      // sliding indicator diameter
                const GAP = 6;      // gap between dots
                const STRIDE = DOT + GAP; // 11px per slot
                const MAX = 5;
                const half = Math.floor(MAX / 2);
                const start = Math.max(0, Math.min(index - half, total - MAX));
                const end = Math.min(total, start + MAX);
                const count = end - start;
                const activeK = index - start; // 0-based position within window
                // Edge dots (hint more content off-screen) get lower opacity
                const dotOpacity = (k) => {
                  const dotIdx = start + k;
                  const isEdge = (dotIdx === start && start > 0) || (dotIdx === end - 1 && end < total);
                  return isEdge ? 0.18 : 0.28;
                };
                return (
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                      gap: GAP,
                      // fixed height ensures the absolute indicator never shifts layout
                      height: IND,
                    }}
                  >
                    {/* Static background dots */}
                    {Array.from({ length: count }, (_, k) => (
                      <div
                        key={start + k}
                        style={{
                          width: DOT,
                          height: DOT,
                          borderRadius: '50%',
                          background: `rgba(255,255,255,${dotOpacity(k)})`,
                          flexShrink: 0,
                          // subtle fade when edge dots appear/disappear
                          transition: 'background 0.3s ease',
                        }}
                      />
                    ))}

                    {/* Sliding indicator: single element, single animation */}
                    <div
                      style={{
                        position: 'absolute',
                        width: IND,
                        height: IND,
                        borderRadius: '50%',
                        background: 'rgba(255,255,255,0.95)',
                        // center on the first dot's center, then slide to active
                        top: '50%',
                        left: (DOT - IND) / 2, // = -1.5 → centers on dot 0
                        transform: `translateY(-50%) translateX(${activeK * STRIDE}px)`,
                        // Smooth slide: Material You standard easing
                        transition: 'transform 0.38s cubic-bezier(0.4, 0, 0.2, 1)',
                        pointerEvents: 'none',
                        // Subtle ring: marks position without blooming
                        boxShadow: '0 0 0 1.5px rgba(255,255,255,0.08)',
                      }}
                    />
                  </div>
                );
              })()}

              {/* → Next */}
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => { e.stopPropagation(); onNext(); }}
                aria-label="Next story"
                style={{
                  width: 26, height: 26, borderRadius: "50%", flexShrink: 0,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: "rgba(255,255,255,0.1)",
                  backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  cursor: "pointer", color: "#fff",
                  // Reveal on hover OR keyboard focus (opacity:0 alone would leave
                  // an invisible-but-focusable control in the tab order).
                  opacity: navHovered || focused ? 1 : 0,
                  transition: "opacity 0.25s ease, background 0.15s",
                  pointerEvents: navHovered || focused ? "auto" : "none",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.2)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.1)"; }}
              >
                <ChevronRightIcon size={11} color="white" />
              </button>

              {/* Pause/play auto-advance. Always visible (unlike the arrows) so
                  the WCAG 2.2.2 pause control is discoverable at rest. */}
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => { e.stopPropagation(); onTogglePause(); }}
                aria-label={paused ? "Resume auto-advance" : "Pause auto-advance"}
                aria-pressed={paused}
                style={{
                  width: 26, height: 26, borderRadius: "50%", flexShrink: 0,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: "rgba(255,255,255,0.1)",
                  backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  cursor: "pointer", color: "#fff",
                  transition: "background 0.15s",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.2)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.1)"; }}
              >
                {paused ? <PlayFill size={11} color="white" /> : <PauseFill size={11} color="white" />}
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};


// ─── Marquee skeleton ─────────────────────────────────────────────────────────

const MarqueeSkeleton = () => (
  <div className="absolute inset-0 rss-marquee-skeleton">
    {/* Headlight sweep: bright band travelling across the accent, on top of
        the scrim + bones (mimics a spotlight sweeping over the card). */}
    <div className="rss-marquee-skeleton__sweep" aria-hidden="true" />
    {/* Source pill placeholder */}
    <div style={{ position: "absolute", top: 10, left: 11, display: "flex", gap: 4 }}>
      <div className="rounded" style={{ width: 48, height: 8, background: "rgba(255,255,255,0.22)" }} />
      <div className="rounded" style={{ width: 28, height: 8, background: "rgba(255,255,255,0.14)" }} />
    </div>
    {/* Title line placeholders */}
    <div style={{ position: "absolute", bottom: 18, left: 11, right: 11 }}>
      <div className="rounded mb-2" style={{ height: 14, width: "92%", background: "rgba(255,255,255,0.2)" }} />
      <div className="rounded mb-2" style={{ height: 14, width: "78%", background: "rgba(255,255,255,0.14)" }} />
      <div className="rounded" style={{ height: 14, width: "40%", background: "rgba(255,255,255,0.1)" }} />
    </div>
  </div>
);

// ─── Error state ─────────────────────────────────────────────────────────────

const facePad = (cols, rows) => (cols === 1 && rows === 1 ? 8 : rows === 1 ? 12 : 16);

// One short line plus one action, sized to the card.
const FeedFace = ({ cols, rows, kind, onAction, absolute = false }) => {
  const copy = {
    none: { line: "Add a feed", verb: "Add feed", icon: <Broadcast size={18} /> },
    error: { line: "Couldn't load feed", verb: "Retry", actionLabel: "Try again", icon: <Rss size={16} /> },
    quiet: { line: "No headlines yet", verb: "Refresh", icon: <Rss size={16} /> },
  }[kind];
  return (
    <div
      className={`flex flex-col ${absolute ? "absolute inset-0" : "flex-1 min-h-0"}`}
      style={{ padding: facePad(cols, rows) }}
    >
      <EmptyFace cols={cols} rows={rows} icon={copy.icon} line={copy.line} verb={copy.verb} actionLabel={copy.actionLabel} onAction={onAction} />
    </div>
  );
};

// ─── Widget ───────────────────────────────────────────────────────────────────

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.rss);
  const { cols, rows, tier } = useWidgetSize();
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Migrate legacy single feedId setting → activeFeedIds. Memoized so the array
  // reference is stable across renders (the `[feedId]` fallback otherwise
  // allocates a fresh array each render, churning downstream memo deps).
  const activeFeedIds = useMemo(() => {
    const rawActive = settings.activeFeedIds;
    if (Array.isArray(rawActive) && rawActive.length > 0) return rawActive;
    if (settings.feedId) return [settings.feedId];
    return DEFAULT_ACTIVE_IDS;
  }, [settings.activeFeedIds, settings.feedId]);

  const customFeeds = useMemo(
    () => (settings.customFeeds ?? []).map((f) =>
      typeof f.active === "boolean" ? f : { ...f, active: true }
    ),
    [settings.customFeeds],
  );
  const viewMode = settings.viewMode ?? "marquee";
  const sourceMode = settings.sourceMode ?? (customFeeds.length > 0 ? "custom" : "presets");

  // Mutually exclusive: only use presets OR custom, never both. Memoized so the
  // array reference is stable: useRssMulti's ref-sync effect (dep: `feeds`)
  // otherwise re-runs on every render.
  const allActiveFeeds = useMemo(() => {
    if (sourceMode === "custom") {
      return customFeeds.filter((f) => f.active !== false).map((f) => ({ label: f.label, url: f.url }));
    }
    return PRESET_FEEDS.filter((p) => activeFeedIds.includes(p.id)).map((p) => ({ label: p.label, url: p.url }));
  }, [sourceMode, customFeeds, activeFeedIds]);

  // Stable string keys for the effect deps below (avoid JSON.stringify
  // expressions in dependency arrays, which are non-idiomatic).
  const feedsKey = allActiveFeeds.map((f) => `${f.label}|${f.url}`).join(",");
  const activeFeedIdsKey = activeFeedIds.join(",");

  // Always use multiResult: useRss (single-feed) was removed as it ran a full
  // fetch+state+interval cycle for a result that was never read.
  const { items, loading, error, refreshedAt, refresh } = useRssMulti(allActiveFeeds);
  const ageLabel = useAgeLabel(refreshedAt);

  // Sync feed config to SW whenever active feeds change
  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.runtime) return;
    const feeds = allActiveFeeds.map(({ label, url }) => ({ label, url }));
    chrome.runtime.sendMessage({ type: "RSS_CONFIG_SYNC", feeds }).catch(() => { });
  }, [feedsKey]);

  // Marquee navigation state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(10);
  const [navDirection, setNavDirection] = useState("next"); // for swipe animation

  // Auto-advance pause state: an explicit user pause (persists across stories)
  // and a transient hover/focus pause (WCAG 2.2.2). The timer below skips when
  // either is active.
  const [paused, setPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);

  // ── Item ordering ────────────────────────────────────────────────────────────
  // `items` is already sorted newest-first by useRssMulti. We preserve that
  // order exactly (never re-order) and only jump to index 0 when the newest
  // headline's link *actually changes*: i.e. genuinely new content arrived.
  //
  // The old "seen-links" logic bubbled any previously-unseen link to the front,
  // so a back-dated or newly-discovered item (e.g. 3 days old) could leapfrog a
  // genuinely fresh one (14 min old). Keeping the date-sorted order guarantees
  // the newest story is always first and the display never flips backward.
  const [orderedItems, setOrderedItems] = useState([]);
  const prevNewestLinkRef = useRef(null);

  useEffect(() => {
    if (!items.length) {
      setOrderedItems([]);
      prevNewestLinkRef.current = null;
      return;
    }
    const newestLink = items[0]?.link;
    const isNewestNew = !!newestLink && newestLink !== prevNewestLinkRef.current;
    // Cap at 100 items: no user scrolls through more in a tiny widget card.
    setOrderedItems(items.slice(0, 100));
    if (isNewestNew) {
      setCurrentIndex(0); // jump to newest
      setNavDirection("next");
    }
    prevNewestLinkRef.current = newestLink;
  }, [items]);

  const displayItems = orderedItems.slice(0, visibleCount);
  const hasMore = orderedItems.length > visibleCount;
  const showSkeleton = loading && orderedItems.length === 0;
  const showError = !!error && !showSkeleton;

  const feedCount = allActiveFeeds.length;
  const feedWord = feedCount === 1 ? "feed" : "feeds";
  // Digest header is narrower: use a compact variant without story count
  const digestLabel = feedCount === 1
    ? allActiveFeeds[0]?.label ?? '1 feed'
    : `${feedCount} ${feedWord}`;

  // Reset state when active feeds change
  useEffect(() => {
    setCurrentIndex(0);
    setVisibleCount(10);
    setNavDirection("next");
    prevNewestLinkRef.current = null;
    setOrderedItems([]);
  }, [activeFeedIdsKey, sourceMode]);

  // Clamp index when items load/shrink
  useEffect(() => {
    if (displayItems.length > 0 && currentIndex >= displayItems.length) setCurrentIndex(0);
  }, [displayItems.length, currentIndex]);

  // Auto-advance for Marquee (spotlight)
  const goNext = useCallback(() => {
    setNavDirection("next");
    // Read the index from the closure (not inside an updater) so the two setters
    // run side-by-side: never call setState inside another setState updater.
    if (currentIndex >= displayItems.length - 2 && hasMore) setVisibleCount((c) => c + 10);
    setCurrentIndex((currentIndex + 1) % displayItems.length);
  }, [currentIndex, displayItems.length, hasMore]);

  useEffect(() => {
    if (viewMode !== "marquee" || displayItems.length <= 1 || showSkeleton || showError || paused || hoverPaused) return;
    const timer = setTimeout(goNext, AUTO_ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [goNext, viewMode, displayItems.length, showSkeleton, showError, paused, hoverPaused]);

  const goPrev = useCallback(() => {
    setNavDirection("prev");
    setCurrentIndex((i) => (i - 1 + displayItems.length) % displayItems.length);
  }, [displayItems.length]);

  const settingsContent = (onClose) => (
    <Settings
      activeFeedIds={activeFeedIds}
      onChangeActiveFeedIds={(v) => updateSetting("activeFeedIds", v)}
      customFeeds={customFeeds}
      onChangeCustomFeeds={(v) => updateSetting("customFeeds", v)}
      sourceMode={sourceMode}
      onChangeSourceMode={(v) => updateSetting("sourceMode", v)}
      viewMode={viewMode}
      onChangeViewMode={(v) => updateSetting("viewMode", v)}
      onClose={onClose}
    />
  );

  const settingsModal = settingsOpen && (
    <BaseSettingsModal title="News Feed" width="w-96" onClose={() => setSettingsOpen(false)}>
      {settingsContent(() => setSettingsOpen(false))}
    </BaseSettingsModal>
  );

  // What to show in place of stories: nothing configured, a failure, or an
  // empty-but-fine feed. `null` means there are stories to render.
  let faceKind = null;
  if (feedCount === 0) faceKind = "none";
  else if (showError) faceKind = "error";
  else if (!showSkeleton && displayItems.length === 0 && !loading) faceKind = "quiet";
  const faceAction = faceKind === "none" ? () => setSettingsOpen(true) : refresh;

  // ── 1x1 glance: how many headlines, latest as the sub line ────────────────
  if (tier === "xs") {
    return (
      <BaseWidget
        settingsContent={settingsContent}
        settingsTitle="News Feed"
        modalWidth="w-96"
        onRemove={onRemove}
      >
        {faceKind ? (
          <FeedFace cols={cols} rows={rows} kind={faceKind} onAction={faceAction} />
        ) : (
          <GlanceTile
            icon={<Broadcast size={14} />}
            value={showSkeleton ? "…" : displayItems.length || 0}
            label="headlines"
            sub={displayItems[0]?.title}
            onClick={displayItems[0]?.link ? () => window.open(displayItems[0].link, "_blank", "noopener") : undefined}
            ariaLabel="Open latest headline"
          />
        )}
        {settingsModal}
      </BaseWidget>
    );
  }

  // 2x1 is a strip: one story, no chrome. Taller or wider cards get a header.
  const strip = rows === 1;

  // ── Spotlight mode ──────────────────────────────────────────────────────────
  if (viewMode === "marquee") {
    return (
      <BaseWidget
        className="relative overflow-hidden"
        settingsContent={settingsContent}
        settingsTitle="News Feed"
        modalWidth="w-96"
        onRemove={onRemove}
      >
        {showSkeleton && <MarqueeSkeleton />}
        {faceKind && <FeedFace cols={cols} rows={rows} kind={faceKind} onAction={faceAction} absolute />}
        {!showSkeleton && !faceKind && displayItems.length > 0 && (
          <MarqueeCard
            key={`${currentIndex}-${navDirection}`}
            item={displayItems[currentIndex]}
            index={currentIndex}
            total={displayItems.length}
            direction={navDirection}
            onRefresh={refresh}
            isLoading={loading}
            onNext={goNext}
            onPrev={goPrev}
            paused={paused}
            onTogglePause={() => setPaused((p) => !p)}
            onHoverChange={setHoverPaused}
            compact={strip}
          />
        )}
        {settingsModal}
      </BaseWidget>
    );
  }

  // ── Digest mode ──────────────────────────────────────────────────────────────
  // Whole rows only: 2x1 one story, 2x2 and 3x2 three, 2x3 five.
  const rowCount = strip ? 1 : rows >= 3 ? 5 : 3;
  const shownItems = displayItems.slice(0, rowCount);
  return (
    <BaseWidget
      className="relative flex flex-col overflow-hidden"
      settingsContent={settingsContent}
      settingsTitle="News Feed" modalWidth="w-96" onRemove={onRemove}
    >
      {!strip && !faceKind && (<>
        <div className="flex items-center gap-1.5 px-3 pt-2.5 pb-2 shrink-0">
          <Broadcast size={13} style={{ color: "var(--w-accent)", flexShrink: 0 }} aria-hidden="true" />
          <span className="w-label font-semibold flex-1 truncate" style={{ color: "var(--w-ink-2)" }}>
            {digestLabel}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {ageLabel && (
              <span className="w-caption" style={{ color: "var(--w-ink-5)" }}>{ageLabel}</span>
            )}
            <button
              onClick={refresh}
              onMouseDown={(e) => e.stopPropagation()}
              disabled={loading}
              aria-label={ageLabel ? `Refresh (last updated ${ageLabel})` : "Refresh feed"}
              className="flex items-center justify-center p-0.5 rounded transition-opacity hover:opacity-70 active:opacity-40"
              style={{ color: "var(--w-ink-5)", background: "none", border: "none", cursor: "pointer" }}
            >
              <RefreshIcon size={12} spinning={loading} />
            </button>
          </div>
        </div>
        <Divider />
      </>)}

      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {faceKind && <FeedFace cols={cols} rows={rows} kind={faceKind} onAction={faceAction} />}

        {showSkeleton && (
          <>{Array.from({ length: rowCount }, (_, i) => <SkeletonRow key={i} isLast={i === rowCount - 1} />)}</>
        )}

        {!showSkeleton && !faceKind && shownItems.map((item, i) => (
          <HeadlineRow
            key={item.link || `${item.title}-${i}`}
            item={item}
            isLast={i === shownItems.length - 1}
            fill
          />
        ))}
      </div>
      {settingsModal}
    </BaseWidget>
  );
};
