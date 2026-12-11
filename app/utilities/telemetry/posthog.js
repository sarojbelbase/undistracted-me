/**
 * PostHog provider: the ONLY file that knows about the PostHog SDK.
 *
 * The telemetry facade (`./index.js`) talks to a generic provider with these
 * methods:
 *   init({ key, host, pageview })  load + start the SDK (pageview: auto $pageview)
 *   identify(id)                   pin the distinct id
 *   register(props)                super properties attached to every event
 *   capture(event, props, options) send one event (options: e.g. { transport: 'sendBeacon' })
 *   optOut()                       stop sending (consent revoked)
 *   isReady()                      SDK loaded
 * To swap analytics vendors
 * (Plausible, Amplitude, Mixpanel, Umami, …), write a new provider file exposing
 * the same four methods and change the single `createProvider()` reference in
 * `index.js`. No call site, event or component changes.
 */

const EXTENSION_SAFE_FLAGS = {
  cross_subdomain_cookie: false, // no cookies: extension/new-tab context
  disable_external_dependency_loading: true, // never injects a <script> (CSP-safe)
  disable_session_recording: true, // no content is captured
  disable_surveys: true,
  autocapture: false,
  capture_pageview: false,
  capture_pageleave: false,
  persistence: 'localStorage',
  advanced_disable_decide: true,
};

export function createPostHogProvider() {
  let client = null;

  return {
    async init({ key, host, pageview = false }) {
      const mod = await import('posthog-js');
      client = mod.default;
      client.init(key, {
        api_host: host,
        ...EXTENSION_SAFE_FLAGS,
        // Web app only: capture $pageview so UTM and referrer are recorded.
        capture_pageview: !!pageview,
      });
    },

    identify(installId) {
      client?.identify(installId);
    },

    register(props) {
      client?.register(props);
    },

    optOut() {
      client?.opt_out_capturing?.();
    },

    capture(event, props, options) {
      if (options) client?.capture(event, props, options);
      else client?.capture(event, props);
    },

    isReady() {
      return !!client;
    },
  };
}
