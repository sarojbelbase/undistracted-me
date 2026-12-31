import { useEffect, useRef } from 'react';
import { mirrorState } from '../../utilities/mirrorStorage';

// True when running inside the Chrome/Firefox extension (not plain browser dev)
const hasChromeApi = () =>
  typeof chrome !== 'undefined' && !!chrome.runtime?.id;

/** Returns true if a snooze window is currently active. */
function isSnoozed() {
  try {
    const v = localStorage.getItem('lookaway_snooze_until');
    return v ? Date.now() < Number(v) : false;
  } catch { return false; }
}

/**
 * Keeps the break alarm, and shows breaks where there is no extension.
 *
 * In the extension a new tab never shows a break: the service worker sets
 * `lookaway_due` and the websites lay the break screen over themselves
 * (content/breakScreen.js). This page only tells the worker the settings.
 * Without the extension a plain `setInterval` calls `onTrigger`.
 */
export const useLookAwayScheduler = ({ enabled, intervalMins, notify = true, onTrigger }) => {
  const triggerRef = useRef(onTrigger);
  useEffect(() => {
    triggerRef.current = onTrigger;
  }, [onTrigger]);

  // ── Sync alarm with the service worker ───────────────────────────────────────
  useEffect(() => {
    if (!hasChromeApi()) return;
    // The SW alarm handler reads the notify preference from storage, later than
    // this: it is written only when it differs.
    mirrorState({ lookaway_notify: notify !== false });
    chrome.runtime.sendMessage({ type: 'LOOKAWAY_SYNC', enabled, intervalMins, notify })
      .catch(() => { }); // SW may still be activating
  }, [enabled, intervalMins, notify]);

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
