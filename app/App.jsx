import "./App.css";
import "./styles/main.scss";
import React, { useState, Suspense, lazy, useEffect, useCallback } from "react";
import {
  useLookAwayScheduler,
  clearLookAwayDue,
  snoozeLookAway,
} from "./components/LookAway/hooks";
import { WidgetGrid } from "./widgets/WidgetGrid";

import { CanvasBackground } from "./components/ui/CanvasBackground";
import { ControlCluster } from "./components/ui/ControlCluster";
import { FocusModeButton } from "./components/ui/FocusModeButton";
import { NoteModeButton } from "./components/ui/NoteModeButton";
import { ProfileChip } from "./components/ui/ProfileChip";
import { ProfileHintPill } from "./components/ui/ProfileHintPill";
import { ArrangeProfileBanner } from "./components/ui/ArrangeProfileBanner";
import { SnackbarHost } from "./components/ui/Snackbar";
import { useSettingsStore, useWidgetInstancesStore } from "./store";
import { STORE_KEY } from "./store/useSettingsStore";
import { seedWidgetInstancesIfEmpty } from "./store/seedWidgetInstances";
import { useGoogleAccountStore } from "./store/useGoogleAccountStore";
import { useUIStore } from "./store/useUIStore";
import { triggerSupportNudge, useSupportStore } from "./store/useSupportStore";
import { useReviewPromptStore } from "./components/ReviewPrompt/reviewPromptStore";
import { useShallow } from "zustand/react/shallow";
import { useAutoTheme } from "./hooks/useAutoTheme";
import { useLocation } from "./hooks/useLocation";
import { useFocusMode } from "./hooks/useFocusMode";
import { useResolvedFocus } from "./hooks/useResolvedFocus";
import { useNoteMode } from "./hooks/useNoteMode";
import { useSettingsPanel } from "./hooks/useSettingsPanel";
import { useArrangeMode } from "./hooks/useArrangeMode";
import { useCanvasBg } from "./hooks/useCanvasBg";
import { useCommandPalette } from "./hooks/useCommandPalette";
import { getCachedPhotoSync, getBgSource } from "./utilities/photos";
import syncEngine from "./utilities/syncEngineFacade";
import { initSyncRefresh } from "./utilities/syncRefresh";
import { initTelemetry, track, TELEMETRY_EVENTS } from "./utilities/telemetry";
import bgImage from "./assets/img/bg.webp";
import { WhatsNewNote } from "./components/WhatsNewNote";

// ── On-demand lazy components ────────────────────────────────────────────────

const _focusModeChunk = (() => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (stored?.state?.defaultView === "focus") {
      return import("./components/FocusMode");
    }
  } catch {
    /* ignore */
  }
  return null;
})();

const FocusMode = lazy(() =>
  (_focusModeChunk ?? import("./components/FocusMode")).then((m) => ({
    default: m.FocusMode,
  })),
);

const _noteModeChunk = (() => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (stored?.state?.defaultView === "note") {
      return import("./components/NoteMode");
    }
  } catch {
    /* ignore */
  }
  return null;
})();

const NoteMode = lazy(() =>
  (_noteModeChunk ?? import("./components/NoteMode")).then((m) => ({
    default: m.NoteMode,
  })),
);

const LookAway = lazy(() =>
  import("./components/LookAway").then((m) => ({ default: m.LookAway })),
);

const SupportNudge = lazy(() => import("./components/SupportNudge"));

const CommandPalette = lazy(() =>
  import("./components/CommandPalette").then((m) => ({
    default: m.CommandPalette,
  })),
);

const QuickTour = lazy(() =>
  import("./components/QuickTour").then((m) => ({ default: m.QuickTour })),
);

const ReviewPrompt = lazy(() =>
  import("./components/ReviewPrompt").then((m) => ({ default: m.ReviewPrompt })),
);
// WidgetCatalog renders at App level (not inside ControlCluster) so keep its
// lazy import here; the preloader is passed down as a prop.
const catalogImport = () =>
  import("./widgets/WidgetCatalog").then((m) => ({ default: m.WidgetCatalog }));
const WidgetCatalog = lazy(catalogImport);
const preloadCatalog = () => catalogImport();

// Settings also renders at App level (not inside ControlCluster) so it can open
// from Focus Mode too; the preloader is passed down for the gear hover.
const settingsImport = () =>
  import("./components/Settings").then((m) => ({ default: m.Settings }));
const Settings = lazy(settingsImport);
const preloadSettings = () => settingsImport();

// ── Dev-only breakpoint indicator ───────────────────────────────────────────
// Wrapped in import.meta.env.DEV so the hook, component and resize listener
// are dead-code-eliminated in production builds: zero runtime cost.

const BP_CONFIG = [
  { name: "xxs", maxWidth: 480, color: "#a78bfa" },
  { name: "xs", maxWidth: 768, color: "#34d399" },
  { name: "sm", maxWidth: 996, color: "#60a5fa" },
  { name: "md", maxWidth: 1200, color: "#fbbf24" },
  { name: "lg", maxWidth: Infinity, color: "#f87171" },
];

const useBreakpoint = import.meta.env.DEV
  ? () => {
    const getW = () =>
      window.innerWidth || document.documentElement.clientWidth || 0;
    const fromW = (w) => ({
      ...(BP_CONFIG.find((bp) => w < bp.maxWidth) ?? BP_CONFIG.at(-1)),
      width: w,
    });
    const [bp, setBp] = React.useState(() => fromW(getW()));
    React.useEffect(() => {
      const update = () => setBp(fromW(getW()));
      globalThis.addEventListener("resize", update);
      update(); // sync after mount in case initial width was 0
      return () => globalThis.removeEventListener("resize", update);
    }, []);
    return bp;
  }
  : null; // tree-shaken in production

const BreakpointBadge = import.meta.env.DEV
  ? () => {
    const bp = useBreakpoint();
    return (
      <div
        className="fixed bottom-3 left-4 z-9999 flex items-center gap-1.5 px-2.5 py-1 rounded-full select-none font-mono text-[11px] font-semibold"
        style={{
          backgroundColor: "rgba(0,0,0,0.65)",
          backdropFilter: "blur(8px)",
          color: bp.color,
          border: `1px solid ${bp.color}40`,
          letterSpacing: "0.06em",
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            backgroundColor: bp.color,
            display: "inline-block",
            flexShrink: 0,
          }}
        />
        {bp.name}
        <span style={{ color: "rgba(255,255,255,0.35)", fontWeight: 400 }}>
          {bp.width}px
        </span>
      </div>
    );
  }
  : () => null; // tree-shaken in production

// ── FocusMode Suspense fallback ────────────────────────────────────────────────
// Synchronously reads localStorage to match the actual background the user configured,
// eliminating the dark flash when the FocusMode chunk is still loading.
const CUSTOM_BG_KEY = "fm_custom_bg_url";
function FMFallback() {
  const src = getBgSource();
  const base = "fixed inset-0 z-50 bg-cover bg-center";
  if (src === "orb") {
    return <div className={base} style={{ backgroundColor: "#060608" }} />;
  }
  if (src === "curated") {
    const photo = getCachedPhotoSync();
    return (
      <div
        className={base}
        style={{ backgroundColor: photo?.color || "#18191b" }}
      />
    );
  }
  if (src === "custom") {
    let url = null;
    try {
      url = localStorage.getItem(CUSTOM_BG_KEY);
    } catch {
      /* ignore */
    }
    if (url)
      return (
        <div
          className={base}
          style={{ backgroundColor: "#18191b", backgroundImage: `url(${url})` }}
        />
      );
  }
  // 'default': show bg.webp (exact match to FocusMode's default state).
  // Keep an opaque dark base so the canvas never shows through before the image
  // (or the FocusMode chunk) is ready.
  return (
    <div
      className={base}
      style={{ backgroundColor: "#18191b", backgroundImage: `url(${bgImage})` }}
    />
  );
}

const App = () => {
  const [showCatalog, setShowCatalog] = useState(false);
  const [showLookAway, setShowLookAway] = useState(false);

  // ── Stores ──────────────────────────────────────────────────────────────────
  const {
    mode,
    accent,
    defaultView,
    cardStyle,
  } = useSettingsStore(
    useShallow((s) => ({
      mode: s.mode,
      accent: s.accent,
      defaultView: s.defaultView,
      cardStyle: s.cardStyle,
    })),
  );
  const { lookAwayEnabled, lookAwayInterval, quiet } = useResolvedFocus();
  const canvasBg = useSettingsStore((s) => s.canvasBg);
  // Gate the lazy support-dialog chunk: only load it when a nudge first opens.
  const supportOpen = useSupportStore((s) => s.open);
  const reviewPromptOpen = useReviewPromptStore((s) => s.open);
  const instances = useWidgetInstancesStore((s) => s.instances);
  const addInstance = useWidgetInstancesStore((s) => s.addInstance);
  const removeInstance = useWidgetInstancesStore((s) => s.removeInstance);
  const settingsOpenAt = useUIStore((s) => s.settingsOpenAt);
  const clearSettingsOpenAt = useUIStore((s) => s.clearSettingsOpenAt);
  const catalogOpenRequest = useUIStore((s) => s.catalogOpenRequest);
  const arrangeToggleRequest = useUIStore((s) => s.arrangeToggleRequest);
  const focusModeRequest = useUIStore((s) => s.focusModeRequest);
  const noteModeRequest = useUIStore((s) => s.noteModeRequest);

  // ── Location (centralized coords, sun times, VPN detection) ─────────────────
  useLocation();

  // ── Google account: silent init (checks for existing token, no OAuth UI) ──
  useEffect(() => {
    useGoogleAccountStore.getState().init();
  }, []);

  // ── Anonymous widget-usage telemetry: defer PostHog off the startup path ──
  // Loads only when a key is set; requestIdleCallback keeps first paint fast.
  useEffect(() => {
    const start = () => initTelemetry();
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(start, { timeout: 3000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(start, 3000);
    return () => clearTimeout(id);
  }, []);

  // ── Cross-device sync: init on mount if previously enabled ──────────────
  useEffect(() => {
    initSyncRefresh();
    syncEngine.initSync();
  }, []);

  // ── Seed default widgets on fresh install / after reset ──────────────────────
  useEffect(() => {
    seedWidgetInstancesIfEmpty();
  }, []);

  // ── Review prompt: check once on mount (users already past the threshold) ──
  useEffect(() => {
    useReviewPromptStore.getState().maybeShowOnMount();
  }, []);

  // ── Theme ───────────────────────────────────────────────────────────────────
  const effectiveMode = useAutoTheme(mode, accent, cardStyle);
  const isDark = effectiveMode === "dark";

  // ── Feature hooks ────────────────────────────────────────────────────────────
  const { showFocusMode, openFocusMode, closeFocusMode } =
    useFocusMode(defaultView);
  const { showNoteMode, openNoteMode, closeNoteMode } =
    useNoteMode(defaultView);

  const {
    showSettings,
    settingsInitialTab,
    panelRef,
    toggleSettings,
    closeSettings,
    openAtTab,
  } = useSettingsPanel();

  // Open Settings at the accounts tab when any widget calls openAccountsDialog().
  useEffect(() => {
    if (settingsOpenAt) {
      openAtTab(settingsOpenAt);
      clearSettingsOpenAt();
    }
  }, [settingsOpenAt, openAtTab, clearSettingsOpenAt]);
  const { arrangeMode, toggleArrangeMode, exitArrangeMode } = useArrangeMode();

  // Command intents from the palette (dispatched via useUIStore request counters).
  useEffect(() => {
    if (!catalogOpenRequest) return;
    setShowCatalog(true);
    closeSettings();
  }, [catalogOpenRequest, closeSettings]);

  useEffect(() => {
    if (!arrangeToggleRequest) return;
    toggleArrangeMode();
  }, [arrangeToggleRequest, toggleArrangeMode]);

  useEffect(() => {
    if (!focusModeRequest) return;
    openFocusMode();
  }, [focusModeRequest, openFocusMode]);

  useEffect(() => {
    if (!noteModeRequest) return;
    openNoteMode();
  }, [noteModeRequest, openNoteMode]);

  const bg = useCanvasBg({ canvasBg, isDark, accent, cardStyle });
  const { commandPaletteOpen, closeCommandPalette } = useCommandPalette();
  // Sync Focus/Note Mode active state so useCommandPalette can route Cmd+K.
  useEffect(() => {
    useUIStore.getState().setFocusModeActive(showFocusMode);
  }, [showFocusMode]);
  useEffect(() => {
    useUIStore.getState().setNoteModeActive(showNoteMode);
  }, [showNoteMode]);

  // Exit arrange mode when the user clicks anywhere outside a drag handle.
  // Skips the arrange-toggle button so its own onClick can handle the toggle.
  useEffect(() => {
    if (!arrangeMode) return;
    const onPointerDown = (e) => {
      if (
        e.target.closest(".widget-drag-handle") ||
        e.target.closest("[data-arrange-toggle]")
      )
        return;
      exitArrangeMode();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [arrangeMode, exitArrangeMode]);

  useLookAwayScheduler({
    enabled: lookAwayEnabled && !quiet,
    intervalMins: lookAwayInterval,
    notify: true,
    onTrigger: () => {
      setShowLookAway(true);
    },
  });

  // Stabilized callbacks for the LookAway overlay: inline arrows would change
  // identity every render and re-run the overlay's 1s countdown effect.
  const handleLookAwayDismiss = useCallback(() => {
    setShowLookAway(false);
    clearLookAwayDue();
    triggerSupportNudge('lookaway');
  }, []);
  const handleLookAwaySnooze = useCallback((mins) => {
    setShowLookAway(false);
    snoozeLookAway(mins);
  }, []);

  // Stabilized handlers for ControlCluster: inline arrows change identity every
  // render, defeating any memo on the cluster.
  const openCatalog = useCallback(() => {
    setShowCatalog(true);
    closeSettings();
    track(TELEMETRY_EVENTS.WIDGET_CATALOG_OPENED);
  }, [closeSettings]);
  const previewLookAway = useCallback(() => {
    setShowLookAway(true);
    closeSettings();
  }, [closeSettings]);

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div
      id="fullscreen"
      data-arrange={arrangeMode ? "true" : undefined}
      className="fixed inset-0 overflow-hidden"
      style={{ background: bg.pageBg }}
    >
      {/* Screen-reader-only H1: anchors the document heading hierarchy so the
          widget <h3> titles aren't orphaned (WCAG 1.3.1). */}
      <h1 className="um-sr-only">Undistracted Me: your distraction-free new tab</h1>

      {/* Snackbar host at App level so the profile Undo snackbar renders without
          a Pocket/quickAccess widget on the canvas. */}
      <SnackbarHost />

      {/* Canvas is only mounted while it's the active view: focus/note modes render
          on their own, so opening a new tab with `defaultView: focus`/`note` never
          paints (or fetches) the canvas behind the distraction-free screen. */}
      {!showFocusMode && !showNoteMode && (
        <>
          <CanvasBackground {...bg} isDark={isDark} />

          {/* Arrange-mode page scrim: dims the canvas background, sits below widgets */}
          <div
            className="absolute inset-0 pointer-events-none transition-opacity duration-300 z-2"
            style={{ background: "rgba(0,0,0,0.28)", opacity: arrangeMode ? 1 : 0 }}
          />

          {/* Arrange-mode per-profile notice (P2-04): explains that layout edits
              apply to the active profile only, with an "Apply to all profiles"
              action. Renders nothing for the Default profile. */}
          {arrangeMode && <ArrangeProfileBanner />}

          <div className="absolute top-5 left-5 z-50 flex items-center gap-2">
            <div
              className="flex items-center rounded-full overflow-hidden"
              style={{
                background: "var(--card-bg)",
                backdropFilter: "var(--card-blur)",
                WebkitBackdropFilter: "var(--card-blur)",
                border: "var(--card-border-width, 1px) solid var(--card-border)",
                boxShadow: "var(--card-shadow)",
              }}
            >
              <FocusModeButton isDark={isDark} onClick={openFocusMode} bare />
              <div className="w-px h-3.5 shrink-0" style={{ background: "var(--card-border)" }} />
              <NoteModeButton isDark={isDark} onClick={openNoteMode} bare />
            </div>
            <ProfileChip />
            {/* One-time Profiles introduction (P3-05); self-gates on 2+ profiles. */}
            <ProfileHintPill />
          </div>

          <ControlCluster
            ref={panelRef}
            isDark={isDark}
            arrangeMode={arrangeMode}
            toggleArrangeMode={toggleArrangeMode}
            showSettings={showSettings}
            toggleSettings={toggleSettings}
            onOpenCatalog={openCatalog}
            onPreloadCatalog={preloadCatalog}
            onPreloadSettings={preloadSettings}
          />

          {showCatalog && (
            <Suspense fallback={null}>
              <WidgetCatalog
                instances={instances}
                onAddInstance={addInstance}
                onRemoveInstance={removeInstance}
                onClose={() => setShowCatalog(false)}
              />
            </Suspense>
          )}

          <div
            className="relative z-3 w-full h-full pt-16"
            style={{ overflowY: "scroll", WebkitOverflowScrolling: "touch" }}
          >
            <WidgetGrid
              instances={instances}
              onRemoveInstance={removeInstance}
              arrangeMode={arrangeMode}
              onExitArrangeMode={exitArrangeMode}
            />
          </div>
        </>
      )}

      {showFocusMode && !showNoteMode && (
        <Suspense fallback={<FMFallback />}>
          <FocusMode
            onExit={closeFocusMode}
            onOpenSettings={openAtTab}
            settingsOpen={showSettings}
          />
        </Suspense>
      )}

      {showNoteMode && (
        <Suspense fallback={null}>
          <NoteMode onExit={closeNoteMode} />
        </Suspense>
      )}

      {showSettings && (
        <Suspense fallback={null}>
          <Settings
            onClose={closeSettings}
            initialTab={settingsInitialTab}
            onPreviewLookAway={previewLookAway}
          />
        </Suspense>
      )}

      {showLookAway && (
        <Suspense fallback={null}>
          <LookAway
            onDismiss={handleLookAwayDismiss}
            onSnooze={handleLookAwaySnooze}
            duration={60}
            isDark={isDark}
          />
        </Suspense>
      )}

      {/* Command Palette: Cmd+K / Ctrl+K */}
      {commandPaletteOpen && !showFocusMode && !showNoteMode && (
        <Suspense fallback={null}>
          <CommandPalette onClose={closeCommandPalette} />
        </Suspense>
      )}

      {/* Quick Tour: shown once per major version on first install / update */}
      <Suspense fallback={null}>
        <QuickTour />
      </Suspense>

      {/* What's new: small one-time note for returning users after an update */}
      <WhatsNewNote />

      {/* Review prompt: one-time, shown after 10 focus sessions */}
      {reviewPromptOpen && (
        <Suspense fallback={null}>
          <ReviewPrompt />
        </Suspense>
      )}

      {/* Support dialog: dependency-injected; opens on a completion trigger.
          Lazy-loaded so its chunk isn't fetched until the first nudge. */}
      {supportOpen && (
        <Suspense fallback={null}>
          <SupportNudge />
        </Suspense>
      )}

      {/* Dev-only breakpoint badge: bottom-left */}
      {import.meta.env.DEV && <BreakpointBadge />}
    </div>
  );
};

export default App;
