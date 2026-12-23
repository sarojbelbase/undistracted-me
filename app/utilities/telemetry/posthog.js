/**
 * PostHog provider: the ONLY file that knows how PostHog is reached.
 *
 * The telemetry facade (`./index.js`) talks to a generic provider with these
 * methods:
 *   init({ key, host })            start the provider
 *   pageview()                     send one $pageview with UTM params (web app)
 *   identify(id)                   pin the distinct id
 *   register(props)                super properties attached to every event
 *   capture(event, props, options) send one event (options: { transport: 'sendBeacon' })
 *   optOut()                       stop sending (consent revoked)
 *   isReady()                      provider started
 *
 * This is a small client for PostHog's public capture API instead of the
 * `posthog-js` SDK. The SDK added ~370 KB of JavaScript to every new tab for
 * features the extension turns off anyway (autocapture, session recording,
 * surveys, feature flags, remote config). What we keep is what the SDK sent
 * with the old flags: the event, a stable distinct id, a 30 minute session id,
 * the standard `$` browser/page props and UTM params on the web $pageview.
 *
 * Events are batched for a moment and posted as `text/plain` JSON (no CORS
 * preflight, same as the SDK). `sendBeacon` is used for pagehide events so
 * they survive the tab closing. Failures are dropped silently: telemetry must
 * never break the app.
 */

import { netFetch } from '../online';

const LIB_VERSION = 'um-lite-1';
const SESSION_KEY = 'um_ph_session';
const DEVICE_KEY = 'um_ph_device';
const DISTINCT_KEY = 'um_ph_distinct';
const SESSION_IDLE_MS = 30 * 60 * 1000;
const SESSION_MAX_MS = 24 * 60 * 60 * 1000;
const FLUSH_DELAY_MS = 1000;
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid', 'msclkid'];

/** UUIDv7 (time-ordered), the id format PostHog uses for sessions and events. */
export function uuidv7(now = Date.now()) {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  let ts = now;
  for (let i = 5; i >= 0; i--) { b[i] = ts % 256; ts = Math.floor(ts / 256); }
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function readJSON(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

/** Rolling session id: new after 30 min idle or 24 h total, like the SDK. */
function sessionId(now) {
  const s = readJSON(SESSION_KEY);
  const fresh = s?.id && now - s.last < SESSION_IDLE_MS && now - s.start < SESSION_MAX_MS;
  const next = fresh ? { ...s, last: now } : { id: uuidv7(now), start: now, last: now };
  writeJSON(SESSION_KEY, next);
  return next.id;
}

function deviceId() {
  let id = readJSON(DEVICE_KEY);
  if (!id) { id = uuidv7(); writeJSON(DEVICE_KEY, id); }
  return id;
}

function browserInfo(ua) {
  const pick = (re) => re.exec(ua)?.[1];
  let browser = 'Unknown', version;
  if ((version = pick(/Edg\/([\d.]+)/))) browser = 'Microsoft Edge';
  else if ((version = pick(/OPR\/([\d.]+)/))) browser = 'Opera';
  else if ((version = pick(/Firefox\/([\d.]+)/))) browser = 'Firefox';
  else if ((version = pick(/Chrome\/([\d.]+)/))) browser = 'Chrome';
  else if ((version = pick(/Version\/([\d.]+).*Safari/))) browser = 'Safari';
  let os = 'Unknown';
  if (/Windows/.test(ua)) os = 'Windows';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'Mac OS X';
  else if (/CrOS/.test(ua)) os = 'Chrome OS';
  else if (/Linux/.test(ua)) os = 'Linux';
  const device = /Mobi|iPhone|Android.*Mobile/.test(ua) ? 'Mobile' : /iPad|Tablet|Android/.test(ua) ? 'Tablet' : 'Desktop';
  return { $browser: browser, $browser_version: version ? parseFloat(version) : undefined, $os: os, $device_type: device };
}

/** An extension page's referrer can be the site that was being opened, so none is sent. */
function referrerProps() {
  const ref = (!location.protocol.endsWith('extension:') && document.referrer) || '$direct';
  let domain = '$direct';
  try { if (ref !== '$direct') domain = new URL(ref).host; } catch { /* keep $direct */ }
  return { $referrer: ref, $referring_domain: domain };
}

function utmProps() {
  const out = {};
  try {
    const q = new URLSearchParams(location.search);
    for (const k of UTM_KEYS) { const v = q.get(k); if (v) out[k] = v; }
  } catch { /* no location */ }
  return out;
}

/** Per-event `$` props the SDK used to add. */
function autoProps() {
  const ua = navigator.userAgent || '';
  return {
    $lib: 'web',
    $lib_version: LIB_VERSION,
    // No query or hash: the blocked page carries the blocked site's name there.
    $current_url: location.href.split(/[?#]/)[0],
    $host: location.host,
    $pathname: location.pathname,
    $screen_height: screen?.height,
    $screen_width: screen?.width,
    $viewport_height: innerHeight,
    $viewport_width: innerWidth,
    ...browserInfo(ua),
    ...referrerProps(),
  };
}

export function createPostHogProvider() {
  let cfg = null;
  let distinctId = null;
  let superProps = {};
  let optedOut = false;
  let queue = [];
  let timer = null;

  const endpoint = () => `${cfg.host.replace(/\/$/, '')}/batch/`;

  function post(batch, beacon) {
    const body = JSON.stringify({ api_key: cfg.key, batch, sent_at: new Date().toISOString() });
    try {
      if (beacon && navigator.sendBeacon?.(endpoint(), new Blob([body], { type: 'text/plain' }))) return;
      netFetch(endpoint(), { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }, { anySite: true }).catch(() => {});
    } catch { /* never throw from telemetry */ }
  }

  function flush(beacon = false) {
    clearTimeout(timer);
    timer = null;
    if (!queue.length || !cfg) return;
    const batch = queue;
    queue = [];
    post(batch, beacon);
  }

  return {
    async init({ key, host }) {
      cfg = { key, host };
      // The identified id is saved, like the SDK did, so nothing sent before
      // identify() runs lands on a throwaway anonymous person.
      distinctId = readJSON(DISTINCT_KEY) || deviceId();
      addEventListener('pagehide', () => flush(true));
    },

    pageview() {
      this.capture('$pageview', utmProps());
    },

    identify(installId) {
      if (!installId) return;
      distinctId = String(installId);
      writeJSON(DISTINCT_KEY, distinctId);
    },

    register(props) {
      superProps = { ...superProps, ...props };
    },

    optOut() {
      optedOut = true;
      queue = [];
      clearTimeout(timer);
    },

    capture(event, props, options) {
      if (!cfg || optedOut) return;
      const now = Date.now();
      queue.push({
        event,
        uuid: uuidv7(now),
        timestamp: new Date(now).toISOString(),
        properties: {
          ...autoProps(),
          ...superProps,
          ...props,
          distinct_id: distinctId,
          $device_id: deviceId(),
          $session_id: sessionId(now),
          $insert_id: Math.random().toString(36).slice(2, 12),
          $time: now / 1000,
        },
      });
      if (options?.transport === 'sendBeacon') flush(true);
      else if (!timer) timer = setTimeout(flush, FLUSH_DELAY_MS);
    },

    isReady() {
      return !!cfg;
    },
  };
}
