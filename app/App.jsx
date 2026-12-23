import "./App.css";
import "./styles/main.scss";
import React, { useState, Suspense, lazy, useEffect, useCallback, useRef } from "react";
import {
  useLookAwayScheduler,
  clearLookAwayDue,
  snoozeLookAway,
} from "./components/LookAway/hooks";
import { BREAK_SECS } from "./constants/notch";
import { SnackbarHost } from "./components/ui/Snackbar";
import { useSettingsStore, useWidgetInstancesStore } from "./store";
import { getPlatform } from "./constants/env";
import { STORE_KEY } from "./store/useSettingsStore";
import { useGoogleAccountStore } from "./store/useGoogleAccountStore";
import { useUIStore } from "./store/useUIStore";
import { triggerSupportNudge, useSupportStore } from "./store/useSupportStore";
import { useReviewPromptStore } from "./components/ReviewPrompt/reviewPromptStore";
import { useShallow } from "zustand/react/shallow";
import { useAutoTheme } from "./hooks/useAutoTheme";
import { useLocation } from "./hooks/useLocation";
import { useNotchPomodoroSync } from "./hooks/useNotchPomodoroSync";
import { useNotchTheme } from "./hooks/useNotchTheme";
import { useFocusMode } from "./hooks/useFocusMode";
import { useNoteMode } from "./hooks/useNoteMode";
import { useSettingsPanel } from "./hooks/useSettingsPanel";
import { useArrangeMode } from "./hooks/useArrangeMode";
import { useCanvasBg } from "./hooks/useCanvasBg";
import { useCommandPalette } from "./hooks/useCommandPalette";
import { getCachedPhotoSync, getBgSource } from "./utilities/photos";
import { initBridge } from "./sync/bridge";
import { tellProblems } from "./sync/tellProblems";
import { watchRequests } from "./profiles/requests";
import { ProfileVeil } from "./components/profiles/ProfileVeil";
import { initTelemetry, track, TELEMETRY_EVENTS } from "./utilities/telemetry";
import { startEngagement } from "./utilities/telemetry/engagement";
import { isTelemetryAllowed } from "./utilities/telemetry/consent";
import { writeUsageSnapshot, deriveTourOutcome, readTourOutcome } from "./utilities/telemetry/usageSnapshot";
import bgImage from "./assets/img/bg.webp";
import { WhatsNewNote } from "./components/WhatsNewNote";
import { tourVariantFor } from "./components/QuickTour/tourDue";
import { initRoutinesRuntime } from "./profiles/routinesRuntime";
import { stopUnusedFeeds } from "./utilities/backgroundFeeds";
import { checkPartWatches } from "./utilities/watcherPage";

// Register the Routines runtime once: `profile`-triggered routines fire when a
// profile activates, and `schedule`-triggered routines tick while the page is
// open. Safe to call at module scope: it is idempotent and never touches DOM.
initRoutinesRuntime();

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

const OtherAccountDialog = lazy(() =>
  import("./components/profiles/ProfileDialogs").then((m) => ({ default: m.OtherAccountDialog })),
);

const ReviewPrompt = lazy(() =>
  import("./components/ReviewPrompt").then((m) => ({ default: m.ReviewPrompt })),
);
// ── Canvas view (the whole widget grid + chrome) behind a lazy boundary ──────
// The canvas is the DEFAULT view, so we preload it eagerly unless the user has
// chosen to launch straight into note/focus mode: then it is never fetched or
// parsed, and the first paint is the distraction-free surface instead of the
// widget grid. Mirrors the _focusModeChunk/_noteModeChunk preloader pattern.
const _canvasViewChunk = (() => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    const dv = stored?.state?.defaultView;
    if (dv !== "note" && dv !== "focus") {
      return import("./components/CanvasView");
    }
  } catch {
    /* ignore */
  }
  return null;
})();

const CanvasView = lazy(() =>
  (_canvasViewChunk ?? import("./components/CanvasView")).then((m) => ({
    default: m.CanvasView,
  })),
);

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

// ── NoteMode Suspense fallback ──────────────────────────────────────────────────
// Minimal full-screen surface matching the note editor's own `--w-surface` and
// z-index so there is no blank flash while the note chunk loads. Matches the
// NoteEditor portal (`z-index: 200` in _notes.scss) so the swap is seamless.
function NoteModeFallback() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 flex items-center justify-center"
      style={{
        background: "var(--w-surface)",
        zIndex: 200,
        color: "var(--w-ink-5)",
      }}
    >
      <span aria-hidden="true">…</span>
    </div>
  );
}

const App = () => {
  const [showLookAway, setShowLookAway] = useState(false);
  // Seconds left in the current break, fixed when it triggers so a tab opened
  // mid-break shows the shared start's remaining time, not a fresh minute.
  const [lookAwayDuration, setLookAwayDuration] = useState(BREAK_SECS);
  // True while the overlay is the Settings preview, not a real break: ending a
  // preview must not clear a break owed in another tab.
  const lookAwayPreviewRef = useRef(false);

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
  const lookAwayEnabled = useSettingsStore((s) => s.lookAwayEnabled);
  const lookAwayInterval = useSettingsStore((s) => s.lookAwayInterval);
  const otherAccount = useGoogleAccountStore((s) => s.other !== null);
  const canvasBg = useSettingsStore((s) => s.canvasBg);
  const quickTourDue = useSettingsStore((s) => tourVariantFor(s.quickTourSeenVersion) !== null);
  // Gate the lazy support-dialog chunk: only load it when a nudge first opens.
  const supportOpen = useSupportStore((s) => s.open);
  const reviewPromptOpen = useReviewPromptStore((s) => s.open);
  const settingsOpenAt = useUIStore((s) => s.settingsOpenAt);
  const clearSettingsOpenAt = useUIStore((s) => s.clearSettingsOpenAt);
  const arrangeToggleRequest = useUIStore((s) => s.arrangeToggleRequest);
  const focusModeRequest = useUIStore((s) => s.focusModeRequest);
  const noteModeRequest = useUIStore((s) => s.noteModeRequest);

  // ── Location (centralized coords, sun times, VPN detection) ─────────────────
  // NOTE: must stay at App level even for note/focus launches: Note Mode's
  // ambient strip (weather) and auto-theme (sun times) both read the location
  // store, so gating this would break weather and dark-mode scheduling there.
  useLocation();

  // Focus sessions started from the notch on a website: take them over and file
  // the ones that finished while no tab was open.
  useNotchPomodoroSync();

  // The worker stops fetching for news and stock widgets that are gone.
  useEffect(() => stopUnusedFeeds(), []);

  // ── Google account: silent init (checks for existing token, no OAuth UI) ──
  // NOTE: canvas-only consumers (calendar/contacts widgets) but kept at App level
  // to avoid a subtle timing change on later canvas switches; it reads an existing
  // token asynchronously and never blocks first paint.
  useEffect(() => {
    useGoogleAccountStore.getState().init();
  }, []);

  // Links from outside this page land here with ?open=<tab>: open Settings there,
  // then strip the param so a refresh does not re-trigger it.
  useEffect(() => {
    try {
      const open = new URLSearchParams(location.search).get('open');
      if (['flows', 'profiles', 'addProfile'].includes(open)) {
        useUIStore.getState().openSettingsDialog(open);
        history.replaceState(null, '', location.pathname + location.hash);
      }
    } catch {
      /* non-extension or malformed URL */
    }
  }, []);

  // ── Anonymous widget-usage telemetry: defer PostHog off the startup path ──
  // Loads only when a key is set; requestIdleCallback keeps first paint fast.
  // NOTE: already deferred past first paint (requestIdleCallback), so it needs no
  // extra note/focus gating.
  useEffect(() => {
    let stopEngagement = () => {};
    let cancelled = false;
    const start = async () => {
      await initTelemetry();
      if (!cancelled) stopEngagement = startEngagement();
      try {
        // Usage snapshot for the uninstall URL: extension only, and never when
        // telemetry consent is off (Firefox without technicalAndInteraction).
        if (getPlatform() !== "extension" || !(await isTelemetryAllowed())) return;
        writeUsageSnapshot({
          widgets: useWidgetInstancesStore.getState().instances.length,
          tour: deriveTourOutcome({
            outcome: readTourOutcome(),
            seenVersion: useSettingsStore.getState().quickTourSeenVersion,
          }),
        });
      } catch { /* best effort */ }
    };
    const cleanup = () => {
      cancelled = true;
      stopEngagement();
    };
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(start, { timeout: 3000 });
      return () => { cancelIdleCallback(id); cleanup(); };
    }
    const id = setTimeout(start, 3000);
    return () => { clearTimeout(id); cleanup(); };
  }, []);

  // Chrome's worker cannot read a CSS selector, so an open tab checks those watches.
  useEffect(() => {
    if (typeof requestIdleCallback !== "function") return undefined;
    const id = requestIdleCallback(() => checkPartWatches().catch(() => {}), { timeout: 5000 });
    return () => cancelIdleCallback(id);
  }, []);

  // ── Changes from other tabs and from sync, and switches asked for elsewhere ──
  // Sync itself starts with the Google account (useGoogleAccountStore.init).
  useEffect(() => {
    initBridge();
    const stops = [watchRequests(), tellProblems()];
    return () => stops.forEach((stop) => stop());
  }, []);

  // ── Review prompt: check once on mount (users already past the threshold) ──
  // NOTE: cheap synchronous localStorage read; the prompt is an App-level modal
  // that can legitimately surface over note mode, so it stays unconditionally.
  useEffect(() => {
    useReviewPromptStore.getState().maybeShowOnMount();
  }, []);

  // ── Theme ───────────────────────────────────────────────────────────────────
  const effectiveMode = useAutoTheme(mode, accent, cardStyle);
  const isDark = effectiveMode === "dark";
  useNotchTheme(isDark, accent);

  // ── Feature hooks ────────────────────────────────────────────────────────────
  const { showFocusMode, openFocusMode, closeFocusMode } =
    useFocusMode(defaultView);
  const { showNoteMode, openNoteMode, closeNoteMode } =
    useNoteMode(defaultView);

  const {
    showSettings,
    settingsInitialTab,
    settingsRequest,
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

  // ── Telemetry: which view people use, and which Settings tab they open ──
  // Buffered by the telemetry facade until PostHog loads, so the first view
  // of a new tab is not lost.
  const currentView = showNoteMode ? "note" : showFocusMode ? "focus" : "dashboard";
  const firstView = useRef(true);
  useEffect(() => {
    track(TELEMETRY_EVENTS.VIEW_SHOWN, { view: currentView, initial: firstView.current });
    firstView.current = false;
  }, [currentView]);
  useEffect(() => {
    if (showSettings) track(TELEMETRY_EVENTS.SETTINGS_OPENED, { tab: settingsInitialTab || "general" });
  }, [showSettings, settingsInitialTab]);

  // Command intents from the palette (dispatched via useUIStore request counters).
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

  // Canvas background: also applied to the #fullscreen wrapper (the solid-mode
  // page background), so it must stay at App level. NOTE: it is a pure useMemo
  // string computation, so computing it in note/focus mode is free; the NoteMode
  // portal (z-200) covers the wrapper background anyway.
  const bg = useCanvasBg({ canvasBg, isDark, accent, cardStyle });
  const { commandPaletteOpen, closeCommandPalette } = useCommandPalette();
  // Sync Focus/Note Mode active state so useCommandPalette can route Cmd+K.
  useEffect(() => {
    useUIStore.getState().setFocusModeActive(showFocusMode);
  }, [showFocusMode]);
  useEffect(() => {
    useUIStore.getState().setNoteModeActive(showNoteMode);
  }, [showNoteMode]);

  // Exit arrange mode when the user clicks the empty canvas. Widgets are the
  // drag surface (no separate handle), so a pointer-down on a card or its remove
  // badge stays inside arrange mode. Skips the arrange-toggle button so its own
  // onClick can handle the toggle.
  useEffect(() => {
    if (!arrangeMode) return;
    const onPointerDown = (e) => {
      if (
        e.target.closest(".react-grid-item") ||
        e.target.closest(".widget-remove") ||
        e.target.closest("[data-arrange-toggle]")
      )
        return;
      exitArrangeMode();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [arrangeMode, exitArrangeMode]);

  useLookAwayScheduler({
    enabled: lookAwayEnabled,
    intervalMins: lookAwayInterval,
    notify: true,
    onTrigger: (startedAt) => {
      const started = startedAt ?? Date.now();
      lookAwayPreviewRef.current = false;
      setLookAwayDuration(Math.max(1, BREAK_SECS - Math.floor((Date.now() - started) / 1000)));
      setShowLookAway(true);
    },
    onClear: () => setShowLookAway(false),
  });

  // Stabilized callbacks for the LookAway overlay: inline arrows would change
  // identity every render and re-run the overlay's 1s countdown effect.
  const handleLookAwayDismiss = useCallback((outcome) => {
    setShowLookAway(false);
    if (lookAwayPreviewRef.current) return;
    clearLookAwayDue();
    // Only a finished break earns the support nudge; a skip is left alone.
    if (outcome === 'done') triggerSupportNudge('lookaway');
  }, []);
  const handleLookAwaySnooze = useCallback((mins) => {
    setShowLookAway(false);
    if (lookAwayPreviewRef.current) return;
    snoozeLookAway(mins);
  }, []);

  // Stabilized handler for Settings' "Preview look away" action: an inline arrow
  // would change identity every render and defeat any memo downstream.
  const previewLookAway = useCallback(() => {
    lookAwayPreviewRef.current = true;
    setLookAwayDuration(BREAK_SECS);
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

      {/* Snackbar host at App level so a snackbar renders without
          a Pocket/quickAccess widget on the canvas. */}
      <SnackbarHost />
      <ProfileVeil />
      {otherAccount && (
        <Suspense fallback={null}>
          <OtherAccountDialog />
        </Suspense>
      )}

      {/* Canvas is only mounted while it's the active view: focus/note modes render
          on their own, so opening a new tab with `defaultView: focus`/`note` never
          paints (or fetches) the canvas behind the distraction-free screen. The
          canvas itself is lazy (see _canvasViewChunk above) so note/focus launches
          skip the widget grid, react-grid-layout and all 18 widgets entirely. */}
      {!showFocusMode && !showNoteMode && (
        <Suspense fallback={null}>
          <CanvasView
            bg={bg}
            isDark={isDark}
            arrangeMode={arrangeMode}
            toggleArrangeMode={toggleArrangeMode}
            exitArrangeMode={exitArrangeMode}
            panelRef={panelRef}
            showSettings={showSettings}
            toggleSettings={toggleSettings}
            closeSettings={closeSettings}
            openFocusMode={openFocusMode}
            openNoteMode={openNoteMode}
            preloadSettings={preloadSettings}
          />
        </Suspense>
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
        <Suspense fallback={<NoteModeFallback />}>
          <NoteMode onExit={closeNoteMode} />
        </Suspense>
      )}

      {showSettings && (
        <Suspense fallback={null}>
          <Settings
            onClose={closeSettings}
            initialTab={settingsInitialTab}
            openRequest={settingsRequest}
            onPreviewLookAway={previewLookAway}
          />
        </Suspense>
      )}

      {showLookAway && (
        <Suspense fallback={null}>
          <LookAway
            onDismiss={handleLookAwayDismiss}
            onSnooze={handleLookAwaySnooze}
            duration={lookAwayDuration}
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

      {/* Quick Tour: shown once per major version on first install / update.
          Gated here so its chunk only loads when a tour is due. */}
      {quickTourDue && (
        <Suspense fallback={null}>
          <QuickTour />
        </Suspense>
      )}

      {/* What's new: small one-time note for returning users after an update */}
      <WhatsNewNote suppressed={showSettings} />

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
