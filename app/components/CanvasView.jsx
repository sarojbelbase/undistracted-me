import { lazy, Suspense, useState, useCallback, useEffect } from "react";
import { CanvasBackground } from "./ui/CanvasBackground";
import { ControlCluster } from "./ui/ControlCluster";
import { FocusModeButton } from "./ui/FocusModeButton";
import { NoteModeButton } from "./ui/NoteModeButton";
import { ProfileChip } from "./ui/ProfileChip";
import { ProfileHintPill } from "./ui/ProfileHintPill";
import { ArrangeProfileBanner } from "./ui/ArrangeProfileBanner";
import { WidgetGrid } from "../widgets/WidgetGrid";
import { useWidgetInstancesStore } from "../store";
import { useUIStore } from "../store/useUIStore";
import { seedWidgetInstancesIfEmpty } from "../store/seedWidgetInstances";
import { track, TELEMETRY_EVENTS } from "../utilities/telemetry";

// WidgetCatalog renders inside the canvas, so its lazy import and hover preloader
// live here (not App) and are never fetched while Note/Focus Mode is active.
const catalogImport = () =>
  import("../widgets/WidgetCatalog").then((m) => ({ default: m.WidgetCatalog }));
const WidgetCatalog = lazy(catalogImport);
const preloadCatalog = () => catalogImport();

// Seed default widgets at most once per page load. The original App-level effect
// ran once on mount; because CanvasView can mount/unmount (note ⇄ canvas) we
// must not re-seed on every remount, or a user who deliberately emptied their
// canvas would get the defaults re-added when they toggle back.
let seededWidgetsThisSession = false;

/**
 * Canvas view: the widget grid plus every canvas-only chrome (background, mode
 * buttons, profile chip, control cluster, arrange scrim and the widget catalog).
 *
 * Extracted behind a lazy boundary so `defaultView: "note"`/`"focus"` launches
 * never fetch or parse react-grid-layout, the 18 widget components, or any of
 * this chrome. App keeps `useCanvasBg`, `useArrangeMode` and `useSettingsPanel`
 * and passes the pieces this view needs down as props (Settings and the Snackbar
 * stay at App level so Focus Mode can still open Settings and profile undo
 * snackbars render without a canvas).
 */
export const CanvasView = ({
  bg,
  isDark,
  arrangeMode,
  toggleArrangeMode,
  exitArrangeMode,
  panelRef,
  showSettings,
  toggleSettings,
  closeSettings,
  openFocusMode,
  openNoteMode,
  preloadSettings,
}) => {
  const [showCatalog, setShowCatalog] = useState(false);

  const instances = useWidgetInstancesStore((s) => s.instances);
  const addInstance = useWidgetInstancesStore((s) => s.addInstance);
  const removeInstance = useWidgetInstancesStore((s) => s.removeInstance);
  const catalogOpenRequest = useUIStore((s) => s.catalogOpenRequest);

  // Seed default widgets on fresh install / after reset. Lives here (not App) so
  // the WIDGET_REGISTRY configs and this work only load/run when the canvas is
  // actually mounted: note/focus launches skip it entirely, and it still runs
  // before the user can meaningfully interact with the grid on later switches.
  // Guarded to run once per page load (see seededWidgetsThisSession above).
  useEffect(() => {
    if (seededWidgetsThisSession) return;
    seededWidgetsThisSession = true;
    seedWidgetInstancesIfEmpty();
  }, []);

  // Command intent from the palette ("add widgets" / Cmd+K route).
  useEffect(() => {
    if (!catalogOpenRequest) return;
    setShowCatalog(true);
    closeSettings();
  }, [catalogOpenRequest, closeSettings]);

  const openCatalog = useCallback(() => {
    setShowCatalog(true);
    closeSettings();
    track(TELEMETRY_EVENTS.WIDGET_CATALOG_OPENED);
  }, [closeSettings]);

  return (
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
  );
};
