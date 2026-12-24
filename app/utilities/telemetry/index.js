/**
 * Telemetry facade: the app's only analytics entry point.
 *
 * Provider-agnostic: every call site talks to this module, never to a vendor
 * SDK. The vendor is isolated behind a small `provider` interface (init /
 * identify / register / capture / optOut / isReady) so swapping PostHog for another library later is
 * a one-line change in `createProvider()` below.
 *
 * Gated on `VITE_POSTHOG_KEY`: without a key (local dev, unit tests) everything
 * here is a no-op and the vendor SDK is never loaded. With a key it is also a
 * no-op in dev mode, on localhost / test hosts and in unpacked extension builds
 * (see `./environment.js`), so local testing never reaches PostHog. Events captured before
 * the SDK finishes its async load are buffered and flushed, so first-render
 * events are never lost to the dynamic-import race.
 */

import { getPlatform, PLATFORMS } from '../../constants/env';
import { APP_VERSION } from '../../constants/version';
import { TELEMETRY_EVENTS, widgetEvent } from './constants';
import { createPostHogProvider } from './posthog';
import { detectBrowser } from './browser';
import { isTelemetryAllowed, watchTelemetryConsent } from './consent';
import { isTelemetryEnvironment } from './environment';
import { getInstallId, getInstallDate } from './installInfo';
import { daysSince, isoWeek } from './uninstallUrl';

export { TELEMETRY_EVENTS, widgetEvent, WIDGET_EVENT_PREFIX } from './constants';

const KEY = import.meta.env.VITE_POSTHOG_KEY;
const HOST = import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com';

// ── Provider (THE swap point) ────────────────────────────────────────────────
// To change analytics vendors, implement the same four methods and replace this
// one call. Nothing else in the app needs to change.
const createProvider = () => createPostHogProvider();

let provider = createProvider();
let ready = false; // true once the SDK is loaded and initialised
let initPromise = null;
const pendingEvents = [];

let blocked = false; // consent denied (Firefox without technicalAndInteraction)
let watching = false;

/** Super properties attached to every event. */
async function buildSuperProps() {
  const date = await getInstallDate();
  let version = APP_VERSION;
  try {
    version = chrome.runtime.getManifest().version || APP_VERSION;
  } catch { /* not an extension */ }
  const props = { app_version: version, browser: detectBrowser(), platform: getPlatform() };
  if (date) {
    props.days_since_install = daysSince(date);
    props.install_week = isoWeek(date);
  }
  return props;
}

function watchConsent() {
  if (watching) return;
  watching = true;
  watchTelemetryConsent((allowed) => {
    if (!allowed) {
      blocked = true;
      pendingEvents.length = 0;
      try { provider.optOut?.(); } catch { /* ignore */ }
    } else if (blocked) {
      blocked = false;
      initPromise = null;
      provider = createProvider();
      ready = false;
      initTelemetry();
    }
  });
}

/**
 * Load and initialise the analytics provider (idempotent). Flushes any events
 * buffered before the SDK was ready, pins the distinct_id to our install id,
 * and emits one guaranteed `app_opened` event per session.
 *
 * `appOpened: false` skips the session ping: used by auxiliary surfaces (the
 * blocked-site page) that share the install id but are not the app itself.
 */
export function initTelemetry({ appOpened = true } = {}) {
  if (!KEY) return Promise.resolve();
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      // Local / test builds: send nothing and keep nothing buffered.
      if (!(await isTelemetryEnvironment())) {
        blocked = true;
        pendingEvents.length = 0;
        return;
      }
      watchConsent();
      if (!(await isTelemetryAllowed())) {
        blocked = true;
        pendingEvents.length = 0;
        return; // no SDK, nothing sent
      }
      blocked = false;
      await provider.init({ key: KEY, host: HOST });

      const installId = await getInstallId();
      if (installId) provider.identify(installId);
      provider.register(await buildSuperProps());
      // Ready only after identify + super props, so no event goes out without
      // them (track() keeps buffering until here).
      ready = true;

      // Web app only: one $pageview so UTM and referrer are recorded.
      if (getPlatform() === PLATFORMS.WEB) provider.pageview?.();

      for (const [event, props, options] of pendingEvents.splice(0)) {
        if (options) provider.capture(event, props, options);
        else provider.capture(event, props);
      }

      if (appOpened) {
        provider.capture(TELEMETRY_EVENTS.APP_OPENED, { platform: getPlatform() });
      }
    } catch {
      provider = createProvider();
      ready = false;
      pendingEvents.length = 0; // never let telemetry break the app
    }
  })();

  return initPromise;
}

/** Capture an event now, or buffer it until the SDK is ready. */
function send(event, props, options) {
  if (blocked) return;
  if (ready) {
    try {
      if (options) provider.capture(event, props, options);
      else provider.capture(event, props);
    } catch {
      /* never throw from telemetry */
    }
  } else {
    pendingEvents.push([event, props, options]);
  }
}

/**
 * Capture any event by name (use a `TELEMETRY_EVENTS.*` constant). No-op unless
 * a key is configured.
 */
export function track(eventName, props = {}, options) {
  if (!KEY) return;
  send(eventName, props, options);
}

/**
 * Capture a widget event: `widget_<verb>` with a `widget_type` prop derived
 * dynamically from the caller. The verb → event-name mapping is driven by
 * `widgetEvent()` in constants.js.
 */
export function trackWidgetEvent(verb, widgetType, props = {}) {
  track(widgetEvent(verb), { widget_type: widgetType, ...props });
}
