import {
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import {
  useFocusTasks,
  useWakeLock,
  useCenterOnDark,
} from "./hooks";
import { useSettingsStore } from "../../store";
import { useWallpaperStore } from "../../store/useWallpaperStore";
import { useShallow } from "zustand/react/shallow";
import { getFMCardVars } from "./theme";
import { getFMAccentVars } from "../../constants/accents";
import { focusPaletteVars, paletteOf } from "../../theme/palettes";
import { APP_SETTINGS_DEFAULTS } from "../../constants/defaults";
import { TopZone } from "./zones/TopZone";
import { CenterZone } from "./zones/CenterZone";
import { BottomZone } from "./zones/BottomZone";
import { LeftZone } from "./zones/LeftZone";
import { RightZone } from "./zones/RightZone";
import { BottomRightZone } from "./zones/BottomRightZone";
import { ZONES } from "./config";

/** The background itself is the Wallpaper component's, mounted below this one. */
export const FocusMode = ({ onExit, onOpenSettings, settingsOpen }) => {
  // Card surface style (glass vs flat): both are always dark-tinted.
  const { cardStyle, accent, canvasBg } = useSettingsStore(
    useShallow((s) => ({ cardStyle: s.cardStyle, accent: s.accent, canvasBg: s.canvasBg })),
  );
  // A Theme palette repaints Focus Mode too, in its dark tone.
  const palette = paletteOf(canvasBg);
  const effectiveCardStyle = cardStyle || APP_SETTINGS_DEFAULTS.cardStyle;

  const { clock: clockDark, search, greet: greetDark } = useCenterOnDark(
    useWallpaperStore((s) => s.shown),
  );
  // Paper and comic draw the search pill as a solid dark surface (see _paper.scss
  // / _comic.scss `:has(> #fm-search)`), so its text stays light on any photo.
  const searchDark = effectiveCardStyle === "glass" ? search : true;

  // ── Fullscreen + UI visiblity ───────────────────────────────────────────────
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [uiVisible, setUiVisible] = useState(true);
  const hideTimerRef = useRef(null);
  useWakeLock(isFullscreen);

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const resetHideTimer = useCallback(() => {
    setUiVisible(true);
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setUiVisible(false), 3000);
  }, []);

  useEffect(() => {
    if (!isFullscreen) {
      setUiVisible(true);
      clearTimeout(hideTimerRef.current);
      return;
    }
    let rafId;
    const onMove = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          resetHideTimer();
          rafId = null;
        });
      }
    };
    globalThis.addEventListener("mousemove", onMove);
    globalThis.addEventListener("mousedown", resetHideTimer);
    resetHideTimer();
    return () => {
      globalThis.removeEventListener("mousemove", onMove);
      globalThis.removeEventListener("mousedown", resetHideTimer);
      clearTimeout(hideTimerRef.current);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isFullscreen, resetHideTimer]);

  const toggleFullscreen = useCallback(() => {
    // Surface failures instead of silently swallowing them (a rejected
    // requestFullscreen in an iframe/headless context otherwise looks like a
    // dead button with no way to diagnose it).
    if (document.fullscreenElement) {
      const p = document.exitFullscreen();
      if (p?.catch) p.catch((err) => console.warn('[focus] exitFullscreen failed:', err));
    } else {
      const p = document.documentElement.requestFullscreen?.();
      if (p?.catch) p.catch((err) => console.warn('[focus] requestFullscreen failed:', err));
    }
  }, []);

  // ── Google auth (shared state for Tasks panel) ──────────────────
  const taskState = useFocusTasks();

  // ── Escape key ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const handleKey = (e) => {
      // A dialog opened from Focus Mode closes on its own Escape: that press
      // must not also leave Focus Mode.
      if (e.key === "Escape" && !settingsOpen && !document.querySelector("dialog[open]")) onExit();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onExit, settingsOpen]);

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden fm-root"
      style={{
        ...getFMCardVars(effectiveCardStyle),
        ...getFMAccentVars(accent),
        ...(palette ? focusPaletteVars(palette) : {}),
      }}
    >
      {/* Cinematic vignette */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 2,
          pointerEvents: "none",
          background:
            "radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,0.5) 100%), linear-gradient(to bottom, rgba(0,0,0,0.28) 0%, transparent 28%, transparent 62%, rgba(0,0,0,0.42) 100%)",
        }}
      />

      {ZONES.center.enable && (
        <CenterZone
          clockOnDark={clockDark}
          searchOnDark={searchDark}
          greetOnDark={clockDark}
        />
      )}
      <div className="fm-panels">
        {ZONES.bottom.enable && <BottomZone greetOnDark={greetDark} />}
        {ZONES.right.enable && <RightZone centerOnDark={clockDark} />}
        {ZONES.left.enable && <LeftZone />}
        {ZONES.bottomRight?.enable && (
          <BottomRightZone
            taskState={taskState}
            centerOnDark={clockDark}
          />
        )}
      </div>
      {ZONES.top.enable && (
        <TopZone
          onExit={onExit}
          isFullscreen={isFullscreen}
          toggleFullscreen={toggleFullscreen}
          uiVisible={uiVisible}
          onOpenSettings={onOpenSettings}
          settingsOpen={settingsOpen}
        />
      )}

    </div>
  );
};
