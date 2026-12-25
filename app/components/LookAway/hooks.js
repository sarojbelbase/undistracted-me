import { useCallback, useEffect, useRef } from 'react';
import { BREAK_FOG_MS, BREAK_STALE_MS, breakLeft } from '../../constants/notch';
import { mirrorState } from '../../utilities/mirrorStorage';

// True when running inside the Chrome/Firefox extension (not plain browser dev)
const hasChromeApi = () =>
  typeof chrome !== 'undefined' && !!chrome.runtime?.id;

// Track the last time the page became hidden (laptop closed / tab switched away).
// We use this to detect laptop-wake scenarios where the alarm fired while the
// machine was asleep: the page was hidden for the whole interval, so we should
// NOT ambush the user with an overlay the moment they open their laptop.
let lastHiddenAt = null;
let lastBackAt = null; // when that absence ended
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      lastHiddenAt = Date.now();
      lastBackAt = null;
    } else {
      lastBackAt = Date.now();
    }
  });
}

/** Returns true if a snooze window is currently active. */
function isSnoozed() {
  // The extension keeps `lookaway_snooze_until` in chrome.storage.local (the notch
  // and this page both write it) and mirrors it here, so this check stays
  // synchronous.
  try {
    const v = localStorage.getItem('lookaway_snooze_until');
    return v ? Date.now() < Number(v) : false;
  } catch { return false; }
}

/**
 * Schedules LookAway breaks that survive tab switches and other apps.
 *
 * Strategy:
 *   - In extension: syncs a `chrome.alarm` via the service worker. When the
 *     alarm fires (even while the user is in VS Code), the SW sets
 *     `chrome.storage.local.lookaway_due`. Whichever tab you are looking at shows
 *     the break: a website through the screen laid over it, this page through the overlay. The
 *     overlay reacts instantly via `chrome.storage.onChanged`, or catches the
 *     pending flag on next mount. When the flag clears (finished, snoozed or
 *     skipped anywhere) `onClear` closes the overlay here too.
 *   - In dev (no extension): falls back to a plain `setInterval`.
 */
export const useLookAwayScheduler = ({ enabled, intervalMins, notify = true, onTrigger, onClear }) => {
  const triggerRef = useRef(onTrigger);
  const clearRef = useRef(onClear);
  useEffect(() => {
    triggerRef.current = onTrigger;
    clearRef.current = onClear;
  }, [onTrigger, onClear]);

  // ── Sync alarm with the service worker ───────────────────────────────────────
  useEffect(() => {
    if (!hasChromeApi()) return;
    // The SW alarm handler reads the notify preference from storage, later than
    // this: it is written only when it differs.
    mirrorState({ lookaway_notify: notify !== false });
    chrome.runtime.sendMessage({ type: 'LOOKAWAY_SYNC', enabled, intervalMins, notify })
      .catch(() => { }); // SW may still be activating
  }, [enabled, intervalMins, notify]);

  // ── React to alarm via chrome.storage.onChanged (works cross-tab) ────────
  useEffect(() => {
    if (!enabled || !hasChromeApi() || !chrome.storage?.onChanged) return;
    const handler = (changes, area) => {
      if (area !== 'local') return;
      // Mirror chrome snooze_until to localStorage for isSnoozed() sync check.
      // Any tab can snooze (the notch too), so mirror it whenever it changes.
      if (changes.lookaway_snooze_until?.newValue) {
        try { localStorage.setItem('lookaway_snooze_until', String(changes.lookaway_snooze_until.newValue)); } catch { /* noop */ }
      }
      if (!changes.lookaway_due) return;
      // Cleared (finished, snoozed or skipped in some tab): drop it here too.
      if (!changes.lookaway_due.newValue) { clearRef.current?.(); return; }
      // Skip if the page is currently hidden or just became visible after a long absence
      if (document.visibilityState === 'hidden') return;
      // An active tab in an unfocused window must not claim the break unseen;
      // the catch-up below re-runs when the window regains focus.
      if (typeof document.hasFocus === 'function' && !document.hasFocus()) return;
      if (lastHiddenAt !== null && (Date.now() - lastHiddenAt) < 3000) return;
      if (isSnoozed()) return;
      // Stamp the shared start here so every surface counts the same minute.
      const shownAt = Number(changes.lookaway_shown_at?.newValue) || 0;
      const start = shownAt || Date.now() + BREAK_FOG_MS;
      if (!shownAt) chrome.storage.local.set({ lookaway_shown_at: start });
      triggerRef.current(start);
    };
    chrome.storage.onChanged.addListener(handler);
    return () => chrome.storage.onChanged.removeListener(handler);
  }, [enabled]);

  // ── On mount: fire if a break was recently due (but skip stale ones) ────
  // "Stale" means the alarm fired but no one was actively at the machine:
  //  a) nobody started it and the flag is older than BREAK_STALE_MS, OR
  //  b) it was started but its shared minute has already elapsed, OR
  //  c) the page was hidden (laptop closed/tab away) for more than half the
  //     interval: this catches the laptop-wake scenario where Chrome fires
  //     catch-up alarms the instant the machine wakes up.
  const catchUp = useCallback(() => {
    if (!enabled || !hasChromeApi() || !chrome.storage?.local) return;
    chrome.storage.local.get(['lookaway_due', 'lookaway_shown_at', 'lookaway_snooze_until'], (result) => {
      const due = result.lookaway_due;
      if (!due) return;
      if (result.lookaway_snooze_until) {
        try { localStorage.setItem('lookaway_snooze_until', String(result.lookaway_snooze_until)); } catch { /* noop */ }
      }
      const now = Date.now();
      const ageMs = now - due;
      const intervalMs = intervalMins * 60_000;
      const shownAt = Number(result.lookaway_shown_at) || 0;

      // A break nobody has started is stale after the shared window. A break
      // already on screen keeps its shared start time, so opening a new tab
      // mid-break shows the same minute rather than a fresh one.
      if (!shownAt && ageMs > BREAK_STALE_MS) {
        chrome.storage.local.remove(['lookaway_due', 'lookaway_shown_at']);
        return;
      }
      if (shownAt && breakLeft(shownAt, now) <= 0) {
        chrome.storage.local.remove(['lookaway_due', 'lookaway_shown_at']);
        return;
      }

      // Page was hidden (laptop asleep / another app) for most of the interval
      // and the break fell due in that time: this is a wake-up, not an active-use
      // break. Time since coming back does not count as away.
      // Do not delete a break another tab is already showing.
      if (lastHiddenAt !== null) {
        const backAt = lastBackAt ?? now;
        if (backAt - lastHiddenAt > intervalMs * 0.5 && due <= backAt) {
          if (!shownAt) chrome.storage.local.remove('lookaway_due');
          return;
        }
      }

      if (isSnoozed()) {
        if (!shownAt) chrome.storage.local.remove('lookaway_due');
        return;
      }
      // Never claim a break from a window the user is not looking at; the
      // focus listener below re-runs this check when they come back.
      if (typeof document.hasFocus === 'function' && !document.hasFocus()) return;
      // No shared start yet: this tab is the first to show it, so the minute
      // starts once the fog has formed (not when the flag was set, which may
      // be minutes old) and gets stamped for every other surface.
      const start = shownAt || Date.now() + BREAK_FOG_MS;
      if (!shownAt) chrome.storage.local.set({ lookaway_shown_at: start });
      triggerRef.current(start);
    });
  }, [enabled, intervalMins]);

  useEffect(() => { catchUp(); }, [catchUp]);

  // ── Catch up when this tab becomes the one being looked at ───────────────
  // A new tab that was unfocused or hidden when the break was due shows it on
  // return, still inside the stale window above.
  useEffect(() => {
    if (!enabled || !hasChromeApi()) return;
    const onShow = () => {
      if (document.visibilityState === 'visible' && document.hasFocus()) catchUp();
    };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    return () => {
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('focus', onShow);
    };
  }, [enabled, catchUp]);

  // ── Dev fallback: plain setInterval (no chrome extension context) ────────
  useEffect(() => {
    if (!enabled || hasChromeApi()) return;
    const id = setInterval(() => {
      if (isSnoozed()) return;
      triggerRef.current();
    }, intervalMins * 60_000);
    return () => clearInterval(id);
  }, [enabled, intervalMins]);
};

/**
 * Call when a break ends: clears the pending flag so the same break doesn't
 * re-trigger. Clearing the flag removes the break from every tab that was
 * showing it.
 */
export const clearLookAwayDue = () => {
  if (hasChromeApi() && chrome.storage?.local) {
    chrome.storage.local.remove(['lookaway_due', 'lookaway_shown_at']);
  }
};

/**
 * Snooze for `mins` minutes. Stores a `lookaway_snooze_until` timestamp that
 * the scheduler checks before triggering. Does NOT reset the alarm schedule -
 * the next alarm still fires at the same cadence; the trigger is just suppressed
 * while the snooze window is active.
 */
export const snoozeLookAway = (mins) => {
  const m = Number(mins);
  if (!Number.isFinite(m) || m < 1 || m > 120) return;
  const until = Date.now() + m * 60_000;
  if (hasChromeApi() && chrome.storage?.local) {
    chrome.storage.local.set({ lookaway_snooze_until: until });
  }
  try { localStorage.setItem('lookaway_snooze_until', String(until)); } catch { /* noop */ }
  clearLookAwayDue();
};
