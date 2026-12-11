/**
 * Telemetry consent gate.
 *
 * Chromium browsers: always allowed (disclosed in the store listing and the
 * privacy policy). Firefox: allowed only when the user granted the optional
 * `technicalAndInteraction` data collection permission (Firefox 140+).
 * Any error resolves to the safe answer for the browser: false on Firefox,
 * true elsewhere. Pure of PostHog: safe to import from the service worker.
 */

import { detectBrowser } from './browser';

export const FIREFOX_CONSENT = 'technicalAndInteraction';

/** The extension namespace, or null (web app, tests). */
const ext = () => (typeof chrome !== 'undefined' && chrome?.runtime ? chrome : null);

export async function isTelemetryAllowed(nav = globalThis.navigator) {
  const firefox = detectBrowser(nav) === 'firefox';
  if (!firefox) return true;
  try {
    const api = ext();
    if (!api?.permissions?.getAll) return false;
    const all = await api.permissions.getAll();
    return Array.isArray(all?.data_collection) && all.data_collection.includes(FIREFOX_CONSENT);
  } catch {
    return false;
  }
}

/**
 * Call `onChange(allowed)` whenever the user grants or revokes consent.
 * No-op where the permissions events are missing. Returns an unsubscribe.
 */
export function watchTelemetryConsent(onChange) {
  try {
    const api = ext();
    const perms = api?.permissions;
    if (!perms?.onAdded || !perms?.onRemoved) return () => {};
    const handler = () => {
      isTelemetryAllowed().then(onChange).catch(() => {});
    };
    perms.onAdded.addListener(handler);
    perms.onRemoved.addListener(handler);
    return () => {
      try {
        perms.onAdded.removeListener(handler);
        perms.onRemoved.removeListener(handler);
      } catch { /* ignore */ }
    };
  } catch {
    return () => {};
  }
}
