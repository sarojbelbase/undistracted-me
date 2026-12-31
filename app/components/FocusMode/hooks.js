import { useState, useEffect, useCallback, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import { useWidgetInstancesStore } from "../../store";
import { isGoogleAuthAvailable } from "../../utilities/googleAuth";
import { useGoogleAccountStore } from "../../store/useGoogleAccountStore";
import { lookOf } from "../../utilities/wallpaperLook";
import { dueToRfc3339 } from "../../widgets/tasks/utils";

const HISTORY_KEY = "fm_search_history";

// ─── Weather (shared hook: also used by Note Mode) ──────────────────────────

export { useFocusWeather } from "../../hooks/useFocusWeather";

// ─── Stocks (delegates to shared hook) ───────────────────────────────────────

export { useStocks as useFocusStocks } from "../../widgets/stock/useStocks";

// ─── Wake Lock ────────────────────────────────────────────────────────────────

export const useWakeLock = (active) => {
  const lockRef = useRef(null);
  useEffect(() => {
    if (!active) {
      lockRef.current?.release().catch(() => { });
      lockRef.current = null;
      return;
    }
    let gone = false;
    const acquire = async () => {
      if (!("wakeLock" in navigator)) return;
      try {
        const lock = await navigator.wakeLock.request("screen");
        // Arrived after leaving: nobody else would release it.
        if (gone) { lock.release().catch(() => { }); return; }
        // The browser takes it back when the tab is hidden. Forget it then, so
        // it is asked for again.
        lock.addEventListener?.("release", () => {
          if (lockRef.current === lock) lockRef.current = null;
        });
        lockRef.current = lock;
      } catch { }
    };
    acquire();
    const onVisible = () => {
      if (document.visibilityState === "visible" && !lockRef.current) acquire();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", onVisible);
      lockRef.current?.release().catch(() => { });
      lockRef.current = null;
    };
  }, [active]);
};

// ─── Center-zone contrast sampler ─────────────────────────────────────────────

/**
 * Per-zone luminance detection: samples three image regions independently
 * so each text element can adapt to the background directly behind it.
 *
 * Approach (Samsung / iOS lock screen pattern):
 *   • Sample a region that covers only the area where the text actually appears.
 *   • Compute relative luminance (WCAG formula, gamma-corrected sRGB).
 *   • Return a boolean per zone: true = text zone is dark → use white text.
 *   • Default to true (safe: white text never disappears on dark photos).
 *
 * Returns: { clock: bool, greet: bool }
 */
const ZONES_CACHE_KEY = "fm_center_on_dark";
const ZONES_CACHE_MAX = 40;
const DARK_ZONES = { clock: true, search: true, greet: true };

function readZonesCache() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ZONES_CACHE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeZonesCache(url, zones) {
  try {
    const cache = readZonesCache();
    delete cache[url];
    cache[url] = zones;
    const keys = Object.keys(cache);
    for (const k of keys.slice(0, Math.max(0, keys.length - ZONES_CACHE_MAX))) delete cache[k];
    localStorage.setItem(ZONES_CACHE_KEY, JSON.stringify(cache));
  } catch { /* storage full or blocked: analysis just reruns next time */ }
}

/**
 * Which text zones sit on a dark part of the picture. The result is cached per
 * picture, and it is worked out on the tiny copy (or the thumbnail) when there is
 * one, so the photo itself is not decoded a second time.
 *
 * @param {{ url: string, src: string, thumb?: string, bundled?: boolean } | null} shown
 *   what the page shows, from useWallpaperStore
 */
export const useCenterOnDark = (shown) => {
  const [zones, setZones] = useState(DARK_ZONES);
  // Our own picture is known to be dark.
  const picture = shown?.bundled ? null : shown;
  const url = picture?.url ?? null;
  useEffect(() => {
    if (!url) {
      setZones(DARK_ZONES);
      return undefined;
    }

    const cached = readZonesCache()[url];
    if (cached && typeof cached.clock === "boolean") {
      setZones(cached);
      return undefined;
    }

    // Immediately assume dark (safe default) while the analysis runs.
    setZones(DARK_ZONES);

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      try {
        const W = 320;
        const H = Math.round((img.naturalHeight / img.naturalWidth) * W);
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, W, H);

        // Helper: compute a perceptual luminance estimate for a pixel rectangle.
        //
        // Algorithm: percentile-weighted blend with complexity bias.
        //  • p20 (dark quintile) weighted most : ensures text stays readable
        //    against the brightest patches too, not just the average.
        //  • Median (p50) for the "typical" look of the zone.
        //  • p80 (bright quintile) weighted least.
        //  • complexityBias: when the zone has a large bright↔dark range (sunset,
        //    edge of window, etc.), nudge the score downward so we lean toward
        //    white text. White + a subtle shadow is legible on BOTH light and dark
        //    patches; pure black text has no fallback on a dark patch.
        //
        // Uses gamma-corrected sRGB → relative luminance (WCAG 2.1).
        const lumOf = (x, y, w, h) => {
          x = Math.max(0, Math.round(x));
          y = Math.max(0, Math.round(y));
          w = Math.min(W - x, Math.round(w));
          h = Math.min(H - y, Math.round(h));
          if (w <= 0 || h <= 0) return 0.5;
          const d = ctx.getImageData(x, y, w, h).data;
          const n = d.length / 4;
          const vals = new Float32Array(n);
          for (let i = 0, j = 0; i < d.length; i += 4, j++) {
            const r = (d[i] / 255) ** 2.2;
            const g = (d[i + 1] / 255) ** 2.2;
            const b = (d[i + 2] / 255) ** 2.2;
            vals[j] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          }
          vals.sort(); // Float32Array sorts numerically by default
          const p20 = vals[Math.floor(n * 0.2)];
          const p50 = vals[Math.floor(n * 0.5)];
          const p80 = vals[Math.floor(n * 0.8)];
          // Clamp bias to 0.10: prevents overcorrection on very contrasty images.
          const complexityBias = Math.min((p80 - p20) * 0.4, 0.1);
          return 0.35 * p20 + 0.45 * p50 + 0.2 * p80 - complexityBias;
        };

        // Clock zone: center 56% wide × middle 30% of height.
        const clockLum = lumOf(W * 0.22, H * 0.33, W * 0.56, H * 0.3);

        // Search bar zone: center 64% wide × band at 52–70% of height.
        // The search bar sits just below the clock, often over the horizon or
        // water: a region that can be much lighter than the sky above.
        const searchLum = lumOf(W * 0.18, H * 0.52, W * 0.64, H * 0.18);

        // Greeting zone: center 72% wide × bottom 22% of height.
        // Samples where the greeting text actually sits (near the bottom).
        const greetLum = lumOf(W * 0.14, H * 0.74, W * 0.72, H * 0.22);

        const next = {
          // Use 0.45 threshold (slightly below midpoint): biases toward
          // keeping white text on ambiguous backgrounds for safety.
          clock: clockLum < 0.45,
          search: searchLum < 0.45,
          greet: greetLum < 0.45,
        };
        setZones(next);
        writeZonesCache(url, next);
      } catch { }
    };
    img.src = lookOf(url)?.tiny || picture.thumb || picture.src;
    return () => {
      cancelled = true;
      img.onload = null;
      img.src = ""; // stops a request that is still going
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  return zones;
};

// ─── Focus Mode world clocks (reads from the first clock widget's settings) ──

export const useFocusTimezones = () => {
  // Read directly from Zustand widgetSettings: reactive to same-tab changes,
  // no polling interval or storage event listener needed.
  const timezones = useWidgetInstancesStore(
    useShallow((s) => {
      const clockInst = s.instances.find((i) => i.type === "clock");
      if (!clockInst) return [];
      const ws = s.widgetSettings[clockInst.id] ?? s.widgetSettings["clock"];
      return ws?.timezones ?? [];
    }),
  );
  return timezones;
};

// ─── Spotify (direct re-export of shared hook) ───────────────────────────────

export { useSpotify as useFocusSpotify } from "../../widgets/media/hooks/useSpotify";

// ─── Search bar utilities (used by panels/SearchBar.jsx) ──────────────────────

export function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

export function switchToTab(tab) {
  /* eslint-disable no-undef */
  if (typeof chrome === "undefined" || !chrome.tabs?.update) return;
  chrome.tabs.update(tab.id, { active: true });
  if (chrome.windows?.update)
    chrome.windows.update(tab.windowId, { focused: true });
  /* eslint-enable no-undef */
}

// ─── Browser media sessions (SoundCloud, YouTube Music, Apple Music, etc.) ───

/**
 * Shared browser-media hook: re-exported for Focus Mode.
 *
 * Reads live sessions from chrome.storage.local['chrome_media_sessions']
 * (written by bg.js) and returns the actively-playing session as a normalized
 * `track` (same smart selection the canvas Media widget uses), plus `sessions`,
 * `sendAction`, `pending` and `skipPending`. See
 * `app/widgets/media/hooks/useChromeMedia.js` for the implementation.
 */
export { useChromeMedia } from "../../widgets/media/hooks/useChromeMedia";

// ─── Focus tasks (Google Tasks) ──────────────────────────────────────────────

const gtasks = () => import("../../utilities/googleTasks");

/** @param {boolean} [enabled] false while the panel is off: nothing is asked for. */
export function useFocusTasks(enabled = true) {
  // Single source of truth: read directly from the Zustand store.
  // When connected flips (connect/disconnect from anywhere in the app),
  // this hook re-renders and the effect below responds immediately.
  const connected = useGoogleAccountStore((s) => s.connected);

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [gtasksConnected, setGtasksConnected] = useState(false);
  // Tracks whether the initial auth attempt has completed (success or failure).
  // Until this is true the panel shows skeleton instead of "Connect Tasks".
  const [hasAttempted, setHasAttempted] = useState(false);

  // Ref mirror of tasks: lets mutation callbacks read the current list without
  // being in their dependency arrays (avoids recreating on every task change).
  const tasksRef = useRef(tasks);
  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  const load = useCallback(async () => {
    if (!isGoogleAuthAvailable()) {
      setHasAttempted(true);
      return;
    }
    setLoading(true);
    try {
      const { fetchGoogleTasks } = await gtasks();
      const list = await fetchGoogleTasks();
      // Disconnected while it was on its way: the list is wiped already.
      if (!useGoogleAccountStore.getState().connected) return;
      setTasks(list);
      setGtasksConnected(true);
    } catch {
      setTasks([]);
      setGtasksConnected(false);
    } finally {
      setLoading(false);
      setHasAttempted(true);
    }
  }, []);

  // React directly to Zustand auth state: no DOM event relay needed.
  // connected=true  → load tasks from API
  // connected=false → wipe all local state immediately, show "not connected"
  useEffect(() => {
    if (!connected) {
      setGtasksConnected(false);
      setTasks([]);
      setHasAttempted(true);
    } else if (enabled) {
      load();
    }
  }, [connected, enabled, load]);

  // `due` is YYYY-MM-DD, from a date written in the name.
  const add = useCallback(async (title, { due } = {}) => {
    if (!title.trim()) return;
    const when = due ? dueToRfc3339(due) : null;
    const optimistic = {
      id: `opt-${Date.now()}`,
      title,
      completed: false,
      due: when,
      notes: null,
      listId: "@default",
    };
    setTasks((prev) => [optimistic, ...prev]);
    try {
      const { addGoogleTask } = await gtasks();
      const created = await addGoogleTask(title, { due: when });
      setTasks((prev) =>
        prev.map((t) => (t.id === optimistic.id ? created : t)),
      );
    } catch {
      setTasks((prev) => prev.filter((t) => t.id !== optimistic.id));
    }
  }, []);

  const toggle = useCallback(async (taskId) => {
    const task = tasksRef.current.find((t) => t.id === taskId);
    if (!task) return;
    const done = !task.completed;
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, completed: done } : t)),
    );
    try {
      const { completeGoogleTask } = await gtasks();
      await completeGoogleTask(taskId, done, task.listId);
    } catch {
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, completed: !done } : t)),
      );
    }
  }, []);

  const edit = useCallback(
    async (taskId, newTitle) => {
      if (!newTitle.trim()) return;
      const task = tasksRef.current.find((t) => t.id === taskId);
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, title: newTitle } : t)),
      );
      try {
        const { updateGoogleTask } = await gtasks();
        await updateGoogleTask(taskId, { title: newTitle }, task?.listId);
      } catch {
        load();
      }
    },
    [load],
  );

  const remove = useCallback(
    async (taskId) => {
      const task = tasksRef.current.find((t) => t.id === taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      try {
        const { deleteGoogleTask } = await gtasks();
        await deleteGoogleTask(taskId, task?.listId);
      } catch {
        load();
      }
    },
    [load],
  );

  return {
    tasks,
    loading,
    gtasksConnected,
    setGtasksConnected,
    hasAttempted,
    add,
    toggle,
    edit,
    remove,
    reload: load,
  };
}
