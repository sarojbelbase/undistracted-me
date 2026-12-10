import { useEffect, useRef } from 'react';

// True when running inside the Chrome/Firefox extension (not plain browser dev)
const hasChromeApi = () =>
  typeof chrome !== 'undefined' && !!chrome.runtime?.id;

// Track the last time the page became hidden (laptop closed / tab switched away).
// We use this to detect laptop-wake scenarios where the alarm fired while the
// machine was asleep: the page was hidden for the whole interval, so we should
// NOT ambush the user with an overlay the moment they open their laptop.
let lastHiddenAt = null;
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      lastHiddenAt = Date.now();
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
 *     the break: a website through the notch, this page through the overlay. The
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
    // Write notify preference directly to storage so the SW alarm handler
    // always sees the latest value even before the message is processed.
    chrome.storage.local.set({ lookaway_notify: notify !== false });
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
      if (lastHiddenAt !== null && (Date.now() - lastHiddenAt) < 3000) return;
      if (isSnoozed()) return;
      triggerRef.current();
    };
    chrome.storage.onChanged.addListener(handler);
    return () => chrome.storage.onChanged.removeListener(handler);
  }, [enabled]);

  // ── On mount: fire if a break was recently due (but skip stale ones) ────
  // "Stale" means the alarm fired but no one was actively at the machine:
  //  a) the flag is older than 1.5× the interval, OR
  //  b) the page was hidden (laptop closed/tab away) for more than half the
  //     interval: this catches the laptop-wake scenario where Chrome fires
  //     catch-up alarms the instant the machine wakes up.
  useEffect(() => {
    if (!enabled || !hasChromeApi() || !chrome.storage?.local) return;
    chrome.storage.local.get(['lookaway_due', 'lookaway_snooze_until'], (result) => {
      const due = result.lookaway_due;
      if (!due) return;
      if (result.lookaway_snooze_until) {
        try { localStorage.setItem('lookaway_snooze_until', String(result.lookaway_snooze_until)); } catch { /* noop */ }
      }
      const ageMs = Date.now() - due;
      const intervalMs = intervalMins * 60_000;

      // Too old: definitely stale
      if (ageMs > intervalMs * 1.5) {
        chrome.storage.local.remove('lookaway_due');
        return;
      }

      // Page was hidden (laptop asleep / another app) for most of the interval
      // right before this mount: this is a wake-up, not an active-use break
      if (lastHiddenAt !== null) {
        const hiddenDurationMs = Date.now() - lastHiddenAt;
        if (hiddenDurationMs > intervalMs * 0.5) {
          chrome.storage.local.remove('lookaway_due');
          return;
        }
      }

      if (isSnoozed()) { chrome.storage.local.remove('lookaway_due'); return; }
      triggerRef.current();
    });
  }, [enabled, intervalMins]);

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
 * re-trigger, and records how it ended (`done`, `skipped` or `snoozed`) so a skip
 * is known rather than forgotten. Clearing the flag removes the break from every
 * tab that was showing it.
 */
export const clearLookAwayDue = (outcome = 'done') => {
  if (hasChromeApi() && chrome.storage?.local) {
    chrome.storage.local.set({ lookaway_last: { at: Date.now(), outcome } });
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
  const until = Date.now() + mins * 60_000;
  if (hasChromeApi() && chrome.storage?.local) {
    chrome.storage.local.set({ lookaway_snooze_until: until });
  }
  try { localStorage.setItem('lookaway_snooze_until', String(until)); } catch { /* noop */ }
  clearLookAwayDue('snoozed');
};
