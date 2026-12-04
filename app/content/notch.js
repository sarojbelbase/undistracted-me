/**
 * Notch content script: a modular Dynamic Island dock injected into every
 * http(s) page.
 *
 * - Reads `notch_settings` ({ enabled, position, modules }) from
 *   chrome.storage.local and reacts live to changes (mirrored there by the
 *   settings store).
 * - Pulls a consolidated state blob via the `NOTCH_GET_STATE` background
 *   handler and re-fetches it on mount, on mirror-key storage changes and on
 *   window focus (debounced).
 * - Renders inside a Shadow DOM root so page CSS cannot break it, or vice
 *   versa. Every glyph is built with createElementNS, never innerHTML.
 *
 * Collapsed it is a slim black bar: the active profile name or a three-dot
 * grip, with tiny status dots on the right edge.
 * Hover, keyboard focus or (on touch) a tap opens an accordion panel that
 * renders the enabled modules in `notch_settings.modules` order.
 *
 * @since 5.2.0 (rewritten as the modular Notch Hub)
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

// Compact 24x24 glyph paths for the action and weather icons, sourced from the
// dooicons registry so the shadow-DOM UI renders the same glyphs as the app.
// Built with createElementNS (never innerHTML).
const P_BOOKMARK_FILL = [
  'M11.8 1c-1.668 0-2.748 0-3.654.294a6 6 0 0 0-3.852 3.852C3.999 6.052 4 7.13 4 8.8V22a1 1 0 0 0 1.65.76l1.795-1.538c.935-.802 1.595-1.367 2.148-1.773.544-.398.927-.599 1.288-.704a4 4 0 0 1 2.238 0c.361.105.744.306 1.288.704.553.406 1.213.971 2.149 1.773l1.793 1.537A1 1 0 0 0 20 22V8.8c0-1.669 0-2.748-.294-3.654a6 6 0 0 0-3.852-3.852C14.948.999 13.87.999 12.2 1z',
];
const P_WATCH_FILL = [
  { d: 'M9.907 1h4.186c.369 0 .731-.001 1.054.085a2.5 2.5 0 0 1 1.768 1.768q.036.138.054.284a4.4 4.4 0 0 1 1.301.408 5 5 0 0 1 2.185 2.185c.302.593.428 1.233.487 1.962.058.707.058 1.582.058 2.665v5.286c0 1.084 0 1.958-.058 2.666-.06.729-.185 1.369-.487 1.961a5 5 0 0 1-2.185 2.185c-.592.302-1.232.428-1.961.487C15.6 23 14.727 23 13.643 23h-3.286c-1.084 0-1.958 0-2.666-.058-.728-.06-1.369-.185-1.96-.487a5 5 0 0 1-2.186-2.185c-.302-.592-.428-1.232-.487-1.961C3 17.6 3 16.727 3 15.643v-5.286c0-1.083 0-1.958.058-2.665.06-.73.185-1.37.487-1.962A5 5 0 0 1 5.73 3.545a4.4 4.4 0 0 1 1.3-.408q.018-.146.055-.284a2.5 2.5 0 0 1 1.768-1.768C9.176 1 9.538 1 9.907 1Zm-.408 2.006c-.107.004-.132.012-.128.011a.5.5 0 0 0-.354.354s-.007.028-.012.128C9 3.61 9 3.759 9 4v.038c0 .228 0 .367.006.472.005.1.012.123.011.12a.5.5 0 0 0 .354.353.6.6 0 0 0 .128.012C9.61 5 9.759 5 10 5h4c.242 0 .39 0 .501-.005.107-.005.132-.013.128-.012a.5.5 0 0 0 .354-.353c-.001.003.006-.02.011-.12.005-.105.006-.244.006-.472V4c0-.241 0-.39-.005-.501-.005-.107-.013-.132-.012-.128a.5.5 0 0 0-.354-.354c.004.001-.021-.007-.128-.011C14.39 3 14.241 3 14 3h-4c-.242 0-.39 0-.501.006ZM8 10a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2zm3 0a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2zm-3 5a1 1 0 1 0 0 2h.01a1 1 0 1 0 0-2zm3 0a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2z', fillRule: 'evenodd' },
];
const P_EYE_SLASH_FILL = [
  'M22.707 2.707a1 1 0 0 0-1.414-1.414l-5.365 5.365C14.782 6.244 13.474 6 12 6 8.572 6 6.07 7.318 4.427 8.976 2.826 10.593 2 12.583 2 14a1 1 0 1 0 2 0c0-.77.524-2.28 1.848-3.617C7.131 9.088 9.128 8 12 8c.852 0 1.625.096 2.323.263l-1.775 1.774a4 4 0 0 0-4.511 4.511l-6.744 6.745a1 1 0 1 0 1.414 1.414z',
  'M20.163 9.63a1 1 0 1 0-1.544 1.27C19.611 12.106 20 13.338 20 14a1 1 0 1 0 2 0c0-1.242-.634-2.909-1.837-4.37Z',
  'M15.874 15a1 1 0 0 0-1.676-.956l-2.154 2.154A1 1 0 0 0 13 17.874 4 4 0 0 0 15.874 15Z',
];
const P_CHECK_LG = [
  'M4.5 12.5 9.5 17.5 19.5 6.5a1.4 1.4 0 1 1 2 2L10.5 20.5a1.4 1.4 0 0 1-2 0L2.5 14.5a1.4 1.4 0 1 1 2-2Z',
];
const P_SUN_FILL = [
  'M12 0c.5523 0 1 .4477 1 1v1c0 .5523-.4477 1-1 1s-1-.4477-1-1V1c0-.5523.4477-1 1-1Z',
  'M3.5147 3.5147c.3905-.3905 1.0237-.3905 1.4142 0l.7071.7071c.3906.3906.3906 1.0237 0 1.4142-.3905.3906-1.0236.3906-1.4142 0l-.707-.707c-.3906-.3906-.3906-1.0238 0-1.4143Z',
  'M20.4853 3.5147c.3905.3905.3905 1.0237 0 1.4142l-.7071.7071c-.3906.3906-1.0237.3906-1.4142 0-.3906-.3905-.3906-1.0236 0-1.4142l.7071-.707c.3905-.3906 1.0237-.3906 1.4142 0Z',
  'M0 12c0-.5523.4477-1 1-1h1c.5523 0 1 .4477 1 1s-.4477 1-1 1H1c-.5523 0-1-.4477-1-1Z',
  'M21 12c0-.5523.4477-1 1-1h1c.5523 0 1 .4477 1 1s-.4477 1-1 1h-1c-.5523 0-1-.4477-1-1Z',
  'M5.636 18.364c.3906.3905.3906 1.0236 0 1.4142l-.707.7071c-.3906.3905-1.0238.3905-1.4143 0s-.3905-1.0237 0-1.4142l.7071-.7071c.3906-.3906 1.0237-.3906 1.4142 0Z',
  'M18.364 18.364c.3905-.3906 1.0236-.3906 1.4142 0l.7071.7071c.3905.3905.3905 1.0237 0 1.4142s-1.0237.3905-1.4142 0l-.7071-.7071c-.3906-.3906-.3906-1.0237 0-1.4142Z',
  'M12 21c.5523 0 1 .4477 1 1v1c0 .5523-.4477 1-1 1s-1-.4477-1-1v-1c0-.5523.4477-1 1-1Z',
  'M5 12c0-3.866 3.134-7 7-7s7 3.134 7 7-3.134 7-7 7-7-3.134-7-7Z',
];
const P_MOON_FILL = [
  'M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10v-.038a1 1 0 0 0-1.846-.53 5.5 5.5 0 1 1-7.586-7.586A1 1 0 0 0 12.038 2z',
];
const P_CLOUD_SUN_FILL = [
  { d: 'M10.652 1.025a1 1 0 0 1 .755 1.196l-.023.097a1 1 0 1 1-1.95-.44l.022-.098a1 1 0 0 1 1.196-.755Zm2.945 6.052a6.39 6.39 0 0 0-6.297 5.33 4.651 4.651 0 0 0 1.097 9.17h8.667A5.517 5.517 0 0 0 19.54 11.13a6.385 6.385 0 0 0-5.944-4.053ZM5.958 2.38a1 1 0 1 0-1.69 1.068l.053.085a1 1 0 1 0 1.69-1.068zM4.011 7.726a5 5 0 0 1 8.514-2.329l-.11.015a8.14 8.14 0 0 0-6.594 5.655 6.4 6.4 0 0 0-1.056.59 5 5 0 0 1-.754-3.931Zm-.166 4.327a1 1 0 0 1 .116.26 6.4 6.4 0 0 0-1.057 1.328 1 1 0 0 1-.523-1.846l.085-.053a1 1 0 0 1 1.379.311Zm11.865-6.45a1 1 0 0 0-1.405-1.336l-.085.054a1 1 0 0 0-.453 1.007c.671.014 1.322.11 1.943.276Zm-13.49.744a1 1 0 1 0-.44 1.951l.097.022a1 1 0 1 0 .441-1.95z', fillRule: 'evenodd' },
];
const P_CLOUD_FILL = [
  'M12.5 4a7.5 7.5 0 0 1 6.965 4.715A6.5 6.5 0 0 1 16.5 21h-10a5.5 5.5 0 0 1-1.383-10.824A7.5 7.5 0 0 1 7.434 5.97 7.47 7.47 0 0 1 12.5 4Z',
];
const P_CLOUD_FOG_FILL = [
  'M12.5 4a7.5 7.5 0 0 1 6.965 4.715A6.5 6.5 0 0 1 16.5 21h-10a5.5 5.5 0 0 1-1.383-10.824A7.5 7.5 0 0 1 7.434 5.97 7.47 7.47 0 0 1 12.5 4Z',
];
const P_CLOUD_DRIZZLE_FILL = [
  'M12.5 2a7.5 7.5 0 0 1 6.965 4.715 6.502 6.502 0 0 1-.504 11.803A3 3 0 0 0 18.6 17.5c.255-.441.401-.954.401-1.5v-2a3 3 0 0 0-5.529-1.615A3 3 0 0 0 12 12c-.535 0-1.037.14-1.471.385A3 3 0 0 0 5 14v2c0 .546.146 1.059.401 1.5a3 3 0 0 0-.394 1.295 5.502 5.502 0 0 1 .11-10.62A7.5 7.5 0 0 1 7.434 3.97 7.47 7.47 0 0 1 12.5 2Z',
  'M9 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z',
  'M17 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z',
  'M13 15a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z',
  'M9 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z',
  'M17 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z',
  'M13 20a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z',
];
const P_CLOUD_RAIN_FILL = [
  'M12.5 2a7.5 7.5 0 0 1 6.965 4.715 6.502 6.502 0 0 1-.504 11.803A3 3 0 0 0 18.6 17.5c.255-.441.401-.954.401-1.5v-2a3 3 0 0 0-5.529-1.615A3 3 0 0 0 12 12c-.535 0-1.037.14-1.471.385A3 3 0 0 0 5 14v2c0 .546.146 1.059.401 1.5a3 3 0 0 0-.394 1.295 5.502 5.502 0 0 1 .11-10.62A7.5 7.5 0 0 1 7.434 3.97 7.47 7.47 0 0 1 12.5 2Z',
  'M9 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z',
  'M17 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z',
  'M13 15a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z',
  'M9 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z',
  'M17 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z',
  'M13 20a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z',
];
const P_CLOUD_RAIN_HEAVY_FILL = [
  'M12.5 2a7.5 7.5 0 0 1 6.965 4.715 6.502 6.502 0 0 1-.504 11.803A3 3 0 0 0 18.6 17.5c.255-.441.401-.954.401-1.5v-2a3 3 0 0 0-5.529-1.615A3 3 0 0 0 12 12c-.535 0-1.037.14-1.471.385A3 3 0 0 0 5 14v2c0 .546.146 1.059.401 1.5a3 3 0 0 0-.394 1.295 5.502 5.502 0 0 1 .11-10.62A7.5 7.5 0 0 1 7.434 3.97 7.47 7.47 0 0 1 12.5 2Z',
  'M9 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z',
  'M17 14a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z',
  'M13 15a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0z',
  'M9 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z',
  'M17 19a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z',
  'M13 20a1 1 0 1 0-2 0v1a1 1 0 1 0 2 0z',
];
const P_CLOUD_SNOW_FILL = [
  'M19.465 6.715a7.502 7.502 0 0 0-14.348 1.46 5.502 5.502 0 0 0-.11 10.62A3 3 0 0 1 5.763 17 3 3 0 0 1 5 15.001V15a3 3 0 0 1 5.895-.79 3 3 0 0 1 2.21 0A3.001 3.001 0 0 1 19 15v.001a3 3 0 0 1-1.34 2.5c.425.282.774.671 1.01 1.128a6.503 6.503 0 0 0 .795-11.914Z',
  'M8 14a1 1 0 0 1 1 1v.001a1 1 0 1 1-2 0V15a1 1 0 0 1 1-1Z',
  'M16 14a1 1 0 0 1 1 1v.001a1 1 0 1 1-2 0V15a1 1 0 0 1 1-1Z',
  'M12 16a1 1 0 0 1 1 1v.001a1 1 0 1 1-2 0V17a1 1 0 0 1 1-1Z',
  'M8 18a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z',
  'M16 19a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z',
  'M12 20a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z',
];
const P_CLOUD_LIGHTNING_FILL = [
  'M12.5 2a7.5 7.5 0 0 1 6.965 4.715 6.502 6.502 0 0 1-1.963 12.209 3.38 3.38 0 0 0-.01-3.27c-.573-1.033-1.57-1.608-2.548-1.767l-.198-.032.795-1.168a3 3 0 0 0-4.962-3.374l-3.041 4.473a3.38 3.38 0 0 0-.204 3.572A3.5 3.5 0 0 0 9.305 19H6.5A5.5 5.5 0 0 1 5.117 8.176 7.5 7.5 0 0 1 7.434 3.97 7.47 7.47 0 0 1 12.5 2Z',
  'M13.887 11.562a1 1 0 1 0-1.654-1.124l-3.052 4.488A1.38 1.38 0 0 0 9.09 16.4a1.55 1.55 0 0 0 1.124.772l3.23.524-2.87 3.69a1 1 0 1 0 1.58 1.228l3.477-4.471.022-.03a1.38 1.38 0 0 0 .09-1.488 1.55 1.55 0 0 0-1.119-.764l-3.297-.534z',
];

const GLYPHS = {
  save: P_BOOKMARK_FILL,
  watch: P_WATCH_FILL,
  hide: P_EYE_SLASH_FILL,
  done: P_CHECK_LG,
};

// Storage keys mirrored by the app. The content script is bundled separately and
// stays dependency-free, so these are literal strings, not STORAGE_KEYS imports.
const SETTINGS_KEY = 'notch_settings';
const HIDDEN_HOSTS_KEY = 'notch_hidden_hosts';

// Keys whose changes mean the consolidated state is stale: re-fetch it.
const MIRROR_KEYS = new Set([
  'um_profile_active_meta',
  'um_notch_pomodoro',
  'um_notch_bookmarks',
  'um_notch_tasks',
  'widget_events',
  'weather_sw_cache',
]);

const DEFAULT_MODULES = [
  'date',
  'weather',
  'pomodoro',
  'topSites',
  'actions',
  'tasks',
  'events',
  'bookmarks',
];

const GENERIC_SUBDOMAINS = new Set([
  'www', 'app', 'web', 'm', 'mobile', 'my', 'go', 'login', 'auth',
  'api', 'dev', 'staging', 'beta', 'secure', 'portal',
]);

const FAVICON_API = 'https://api.undistracted.me/favicon';

let host = null;
let shadow = null;
let navEl = null;
let pillEl = null;
let idleEl = null;
let dotsEl = null;
let panelEl = null;
let modulesEl = null;
let tipEl = null;

let settings = { enabled: true, position: 'top', modules: DEFAULT_MODULES };
let state = {
  meta: null,
  topSites: [],
  weather: null,
  pomodoro: null,
  bookmarks: [],
  tasks: { pending: 0, dueSoon: 0, overdue: 0 },
  events: [],
  date: { en: '', ne: '' },
  time: { h: 0, m: 0, s: 0 },
};
const moduleNodes = new Map();

let closeTimer = 0;
let tipTimer = 0;
let refetchTimer = 0;
let clockTimer = 0;

const FINE_POINTER = window.matchMedia('(hover: hover) and (pointer: fine)');

// -- Small helpers ------------------------------------------------------------

function el(tag, className) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  return n;
}

function getHostname(url) {
  try {
    return new URL(url.startsWith('http') ? url : `https://${url}`).hostname;
  } catch {
    return url;
  }
}

/** Human-readable label for a site, e.g. "Github", "Youtube". */
function shortName(url) {
  const hostname = getHostname(url);
  const parts = hostname.split('.');
  const label =
    parts.find((p) => p && !GENERIC_SUBDOMAINS.has(p)) || parts[0] || hostname;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function faviconUrl(hostname) {
  return `${FAVICON_API}?domain=${encodeURIComponent(hostname)}&sz=64`;
}

/** Today's date as YYYY-MM-DD in local time (matches widget event dates). */
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fmtMMSS(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Silently swallow calls made after the extension is reloaded/updated. */
function contextInvalidated(e) {
  return !!e && String(e?.message ?? '').includes('Extension context invalidated');
}

function makeSvg(paths, size) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  for (const entry of paths ?? []) {
    const path = document.createElementNS(SVG_NS, 'path');
    if (typeof entry === 'string') {
      path.setAttribute('d', entry);
    } else {
      path.setAttribute('d', entry.d);
      if (entry.fillRule) {
        path.setAttribute('fill-rule', entry.fillRule);
        path.setAttribute('clip-rule', entry.fillRule);
      }
    }
    svg.appendChild(path);
  }
  return svg;
}

/** Build an action glyph from path data with createElementNS. */
function glyph(name) {
  return makeSvg(GLYPHS[name] ?? [], 14);
}

/** Pick a filled weather glyph for a WMO code (mirrors getWeatherIcon). */
function weatherGlyph(code, isDay) {
  const c = Number(code);
  let paths;
  if (c === 0) paths = isDay ? P_SUN_FILL : P_MOON_FILL;
  else if (c <= 2) paths = P_CLOUD_SUN_FILL;
  else if (c === 3) paths = P_CLOUD_FILL;
  else if (c === 45 || c === 48) paths = P_CLOUD_FOG_FILL;
  else if (c >= 51 && c <= 57) paths = P_CLOUD_DRIZZLE_FILL;
  else if (c >= 61 && c <= 67) paths = P_CLOUD_RAIN_FILL;
  else if (c >= 71 && c <= 77) paths = P_CLOUD_SNOW_FILL;
  else if (c >= 80 && c <= 82) paths = P_CLOUD_RAIN_HEAVY_FILL;
  else if (c >= 85 && c <= 86) paths = P_CLOUD_SNOW_FILL;
  else if (c >= 95) paths = P_CLOUD_LIGHTNING_FILL;
  else paths = P_CLOUD_FILL;
  return makeSvg(paths, 14);
}

// -- Module registry ----------------------------------------------------------
// Each module is id -> { mount(state) -> node, update(node, state) }.
// `mount` builds the node and paints it; `update` re-paints in place on every
// refetch. The optional `tick(node)` runs once per second from the shell's
// single clock interval (no per-module setInterval).

function mountWeather(state) {
  const root = el('div', 'module module--weather');
  updateWeather(root, state);
  return root;
}

function updateWeather(node, state) {
  node.textContent = '';
  const w = state.weather;
  if (!w) {
    node.hidden = true;
    return;
  }
  node.hidden = false;
  const icon = weatherGlyph(w.code, w.isDay);
  icon.classList.add('weather__icon');
  const temp = el('span', 'weather__temp');
  temp.textContent = `${Math.round(w.temperature ?? 0)}°`;
  const row = el('div', 'weather__row');
  row.append(icon, temp);
  node.appendChild(row);
  if (w.description) {
    const desc = el('span', 'weather__desc');
    desc.textContent = w.description;
    node.appendChild(desc);
  }
  if (w.city) {
    const city = el('span', 'weather__city');
    city.textContent = w.city;
    node.appendChild(city);
  }
}

function mountPomodoro(state) {
  const root = el('div', 'module module--pomodoro');
  updatePomodoro(root, state);
  return root;
}

function phaseLabel(sessionType, preset) {
  if (preset) return preset;
  if (sessionType === 'break') return 'Break';
  if (sessionType === 'longBreak') return 'Long break';
  return 'Focus';
}

function paintPomodoroTime(node) {
  const endAt = Number(node.dataset.endAt) || 0;
  const remain = Math.max(0, endAt - Date.now());
  const timeEl = node.querySelector('.pomo__time');
  if (timeEl) timeEl.textContent = fmtMMSS(remain);
}

function updatePomodoro(node, state) {
  const p = state.pomodoro;
  if (!p?.running) {
    node.hidden = true;
    return;
  }
  node.hidden = false;
  node.textContent = '';
  node.dataset.endAt = String(Date.now() + (p.remaining ?? 0));
  node.append(el('span', 'pomo__time'), el('span', 'pomo__label'));
  node.querySelector('.pomo__label').textContent = phaseLabel(p.sessionType, p.preset);
  paintPomodoroTime(node);
}

function tickPomodoro(node) {
  if (!node.hidden) paintPomodoroTime(node);
}

function mountTopSites(state) {
  const root = el('div', 'module module--topsites');
  updateTopSites(root, state);
  return root;
}

function buildTile(site) {
  const name = shortName(site.url);

  const a = el('a', 'tile');
  a.href = site.url;
  a.target = '_blank';
  a.rel = 'noreferrer';
  a.setAttribute('aria-label', name);

  const img = el('img');
  img.src = faviconUrl(site.host || getHostname(site.url));
  img.alt = '';
  img.loading = 'lazy';

  const initial = el('span', 'tile__initial');
  initial.textContent = (name.charAt(0) || '?').toUpperCase();

  img.addEventListener('load', () => {
    initial.style.display = 'none';
  });
  img.addEventListener('error', () => {
    img.style.display = 'none';
  });

  a.append(img, initial);
  return a;
}

function updateTopSites(node, state) {
  node.textContent = '';
  const sites = (state.topSites ?? []).slice(0, 6);
  if (!sites.length) {
    node.hidden = true;
    return;
  }
  node.hidden = false;
  for (const site of sites) node.appendChild(buildTile(site));
}

function mountActions(state) {
  const root = el('div', 'module module--actions');
  updateActions(root, state);
  return root;
}

function updateActions(node) {
  node.textContent = '';
  node.appendChild(buildAction('save', 'Save to Pocket', (btn) => handleAction('save', btn)));
  node.appendChild(buildAction('watch', 'Watch this page', (btn) => handleAction('watch', btn)));
  node.appendChild(buildAction('hide', 'Hide on this site', () => hideOnSite()));
}

function mountTasks(state) {
  const root = el('div', 'module module--tasks');
  updateTasks(root, state);
  return root;
}

function openDashboard() {
  try {
    chrome.tabs?.create({ url: chrome.runtime.getURL('entries/index.html') });
  } catch (e) {
    contextInvalidated(e);
  }
}

function updateTasks(node, state) {
  const t = state.tasks ?? {};
  const pending = t.pending ?? 0;
  const due = (t.dueSoon ?? 0) + (t.overdue ?? 0);
  node.textContent = '';
  const btn = el('button', 'tasks__row');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Open dashboard tasks');
  const main = el('span', 'tasks__main');
  main.textContent = `${pending} task${pending === 1 ? '' : 's'}`;
  btn.appendChild(main);
  if (due > 0) {
    const sub = el('span', 'tasks__sub');
    sub.textContent = `${due} due`;
    btn.appendChild(sub);
  }
  btn.addEventListener('click', openDashboard);
  node.appendChild(btn);
}

function mountEvents(state) {
  const root = el('div', 'module module--events');
  updateEvents(root, state);
  return root;
}

function shortEventTime(ev) {
  if (!ev.startTime) return ev.startDate ?? '';
  const [h, m] = ev.startTime.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  const mm = String(m).padStart(2, '0');
  return `${hh}:${mm} ${ampm}`;
}

function updateEvents(node, state) {
  const evs = state.events ?? [];
  node.textContent = '';
  if (!evs.length) {
    node.hidden = true;
    return;
  }
  node.hidden = false;
  const ev = evs[0];
  const title = el('span', 'events__title');
  title.textContent = ev.title ?? '';
  const time = el('span', 'events__time');
  time.textContent = shortEventTime(ev);
  node.append(title, time);
}

function mountBookmarks(state) {
  const root = el('div', 'module module--bookmarks');
  updateBookmarks(root, state);
  return root;
}

function buildBookmarkRow(b) {
  const a = el('a', 'bm');
  a.href = b.url;
  a.target = '_blank';
  a.rel = 'noreferrer';

  const img = el('img', 'bm__icon');
  img.src = faviconUrl(getHostname(b.url));
  img.alt = '';

  const initial = el('span', 'bm__initial');
  const name = b.title || b.url;
  initial.textContent = (name.charAt(0) || '?').toUpperCase();
  img.addEventListener('load', () => {
    initial.style.display = 'none';
  });
  img.addEventListener('error', () => {
    img.style.display = 'none';
  });

  const label = el('span', 'bm__title');
  label.textContent = name;

  a.append(img, initial, label);
  return a;
}

function updateBookmarks(node, state) {
  const bms = (state.bookmarks ?? []).slice(0, 5);
  node.textContent = '';
  if (!bms.length) {
    node.hidden = true;
    return;
  }
  node.hidden = false;
  for (const b of bms) node.appendChild(buildBookmarkRow(b));
}

function mountDate(state) {
  const root = el('div', 'module module--date');
  updateDate(root, state);
  return root;
}

function updateDate(node, state) {
  node.textContent = '';
  const d = state.date ?? {};
  if (!d.ne && !d.en) {
    node.hidden = true;
    return;
  }
  node.hidden = false;
  if (d.ne) {
    const ne = el('span', 'date__ne');
    ne.textContent = d.ne;
    node.appendChild(ne);
  }
  if (d.en) {
    const en = el('span', 'date__en');
    en.textContent = d.en;
    node.appendChild(en);
  }
}

const MODULES = {
  date: { mount: mountDate, update: updateDate },
  weather: { mount: mountWeather, update: updateWeather },
  pomodoro: { mount: mountPomodoro, update: updatePomodoro, tick: tickPomodoro },
  topSites: { mount: mountTopSites, update: updateTopSites },
  actions: { mount: mountActions, update: updateActions },
  tasks: { mount: mountTasks, update: updateTasks },
  events: { mount: mountEvents, update: updateEvents },
  bookmarks: { mount: mountBookmarks, update: updateBookmarks },
};

// -- Rendering ----------------------------------------------------------------

function hasLive() {
  if (state.pomodoro?.running) return true;
  const today = todayStr();
  return (state.events ?? []).some((ev) => ev.startDate === today);
}

function hasTasksDue() {
  const t = state.tasks ?? {};
  return (t.overdue ?? 0) > 0 || (t.dueSoon ?? 0) > 0;
}

function buildStatusDot(kind, title) {
  const d = el('span', `sdot sdot--${kind}`);
  d.setAttribute('aria-hidden', 'true');
  if (title) d.setAttribute('title', title);
  return d;
}

/** Collapsed pill: profile identity (or grip) plus status dots. */
function renderPill() {
  if (!idleEl || !dotsEl) return;

  idleEl.textContent = '';
  const showProfile = state.meta && !state.meta.isDefault && state.meta.name;
  if (showProfile) {
    const name = el('span', 'name');
    name.textContent = state.meta.name;
    idleEl.append(name);
  } else {
    const grip = el('span', 'grip');
    grip.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) grip.appendChild(document.createElement('i'));
    idleEl.appendChild(grip);
  }

  dotsEl.textContent = '';
  if (hasLive()) dotsEl.appendChild(buildStatusDot('live', 'A focus timer or event is live'));
  if (hasTasksDue()) dotsEl.appendChild(buildStatusDot('tasks', 'Tasks need attention'));
}

/** Expanded panel: modules in `settings.modules` order, each only if enabled. */
function renderModules() {
  if (!modulesEl) return;
  modulesEl.textContent = '';

  const order = (Array.isArray(settings.modules) ? settings.modules : DEFAULT_MODULES)
    .filter((id) => MODULES[id]);

  // First pass: mount or update every node so hidden state is correct.
  const nodes = order.map((id) => {
    let node = moduleNodes.get(id);
    if (!node) {
      node = MODULES[id].mount(state);
      moduleNodes.set(id, node);
    }
    MODULES[id].update(node, state);
    return node;
  });

  // Second pass: stagger only visible modules, append in order.
  let i = 0;
  for (const node of nodes) {
    if (node.hidden) node.style.removeProperty('--i');
    else node.style.setProperty('--i', i++);
    modulesEl.appendChild(node);
  }
}

function renderAll() {
  renderPill();
  renderModules();
}

// -- Actions ------------------------------------------------------------------

function buildAction(key, label, onClick) {
  const btn = el('button', 'act');
  btn.type = 'button';
  btn.setAttribute('aria-label', label);
  btn.appendChild(glyph(key));
  btn.addEventListener('click', () => onClick(btn));
  return btn;
}

async function handleAction(action, button) {
  try {
    const res = await chrome.runtime.sendMessage({ type: 'NOTCH_ACTION', action });
    if (res?.ok) {
      swapGlyph(button, 'done');
      setTimeout(() => {
        if (button.isConnected) swapGlyph(button, action);
      }, 1200);
    } else {
      failAction(button);
    }
  } catch (e) {
    contextInvalidated(e);
    failAction(button);
  }
}

function swapGlyph(button, name) {
  button.textContent = '';
  button.appendChild(glyph(name));
}

function failAction(button) {
  shake(button);
  showErrorTip(button, 'Could not save');
}

function shake(el2) {
  el2.classList.add('shake');
  el2.addEventListener('animationend', () => el2.classList.remove('shake'), {
    once: true,
  });
}

async function hideOnSite() {
  const hostname = location.hostname;
  if (!hostname) return;
  try {
    const res = await chrome.storage.local.get(HIDDEN_HOSTS_KEY);
    const current = Array.isArray(res?.[HIDDEN_HOSTS_KEY]) ? res[HIDDEN_HOSTS_KEY] : [];
    if (!current.includes(hostname)) {
      current.push(hostname);
      await chrome.storage.local.set({ [HIDDEN_HOSTS_KEY]: current });
    }
  } catch (e) {
    contextInvalidated(e);
  }
  unmount();
}

// -- Placement, open/close and tip --------------------------------------------

function normalizePosition(pos) {
  return pos === 'bottom' || pos === 'left' || pos === 'right' ? pos : 'top';
}

function positionHost() {
  if (!host) return;
  const p = normalizePosition(settings.position);
  host.setAttribute('data-edge', p);
  const s = host.style;
  s.top = 'auto';
  s.bottom = 'auto';
  s.left = 'auto';
  s.right = 'auto';
  s.transform = 'none';
  if (p === 'top') {
    s.top = '0';
    s.left = '50%';
    s.transform = 'translateX(-50%)';
  } else if (p === 'bottom') {
    s.bottom = '0';
    s.left = '50%';
    s.transform = 'translateX(-50%)';
  } else if (p === 'left') {
    s.left = '0';
    s.top = '50%';
    s.transform = 'translateY(-50%)';
  } else {
    s.right = '0';
    s.top = '50%';
    s.transform = 'translateY(-50%)';
  }
}

function isOpen() {
  return !!navEl?.hasAttribute('data-open');
}

function setOpen(next) {
  if (!navEl) return;
  clearTimeout(closeTimer);
  navEl.toggleAttribute('data-open', next);
  if (!next) hideTip();
}

function scheduleClose() {
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => setOpen(false), 160);
}

function wire(nav) {
  if (FINE_POINTER.matches) {
    nav.addEventListener('pointerenter', () => {
      clearTimeout(closeTimer);
      setOpen(true);
    });
    nav.addEventListener('pointerleave', () => {
      if (!nav.contains(shadow.activeElement)) scheduleClose();
    });
  }

  nav.addEventListener('focusin', () => setOpen(true));
  nav.addEventListener('focusout', (e) => {
    if (!nav.contains(e.relatedTarget)) setOpen(false);
  });
  nav.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      shadow.activeElement?.blur();
      setOpen(false);
    }
  });

  // Coarse pointers open/close with a tap instead of hover.
  pillEl.addEventListener('click', () => {
    if (!FINE_POINTER.matches) setOpen(!isOpen());
  });

  // Hover/focus tooltips for interactive items.
  const ITEM_SEL = '.tile, .act, .bm';
  nav.addEventListener('pointerover', (e) => {
    const item = e.target.closest(ITEM_SEL);
    if (item) scheduleTip(item);
    else hideTip();
  });
  nav.addEventListener('pointerout', (e) => {
    if (e.target.closest(ITEM_SEL)) hideTip();
  });
  nav.addEventListener('focusin', (e) => {
    const item = e.target.closest(ITEM_SEL);
    if (item) scheduleTip(item);
  });
  nav.addEventListener('focusout', (e) => {
    if (e.target.closest(ITEM_SEL)) hideTip();
  });
}

function scheduleTip(item) {
  const label = item?.getAttribute('aria-label');
  if (!label) return;
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => positionTip(item, label), 300);
}

function positionTip(item, label) {
  if (!tipEl || !item || !item.isConnected || !host) return;
  const hostRect = host.getBoundingClientRect();
  const itemRect = item.getBoundingClientRect();
  // Anchor the tip to the item, not the host edge: the previous CSS-only
  // `top: calc(100% + 6px)` was correct only for the top/bottom edge (where
  // the panel spans the full host height) and drifted far off the item on the
  // left/right edges. Tracking the item vertically makes all four edges agree.
  tipEl.style.left = `${itemRect.left + itemRect.width / 2 - hostRect.left}px`;
  if (host.getAttribute('data-edge') === 'bottom') {
    tipEl.style.top = 'auto';
    tipEl.style.bottom = `${hostRect.bottom - itemRect.top + 6}px`;
  } else {
    tipEl.style.bottom = 'auto';
    tipEl.style.top = `${itemRect.bottom - hostRect.top + 6}px`;
  }
  tipEl.textContent = label;
  tipEl.toggleAttribute('data-show', true);
}

function hideTip() {
  clearTimeout(tipTimer);
  if (tipEl) tipEl.toggleAttribute('data-show', false);
}

function showErrorTip(item, label) {
  clearTimeout(tipTimer);
  positionTip(item, label);
  tipTimer = setTimeout(() => {
    if (tipEl && tipEl.textContent === label) {
      tipEl.toggleAttribute('data-show', false);
    }
  }, 1500);
}

// -- State fetching -----------------------------------------------------------

async function loadSettings() {
  try {
    const res = await chrome.storage.local.get(SETTINGS_KEY);
    if (res?.[SETTINGS_KEY]) settings = { ...settings, ...res[SETTINGS_KEY] };
    if (!Array.isArray(settings.modules)) settings.modules = DEFAULT_MODULES;
  } catch (e) {
    contextInvalidated(e);
  }
}

async function loadHiddenHosts() {
  try {
    const res = await chrome.storage.local.get(HIDDEN_HOSTS_KEY);
    return Array.isArray(res?.[HIDDEN_HOSTS_KEY]) ? res[HIDDEN_HOSTS_KEY] : [];
  } catch (e) {
    contextInvalidated(e);
    return [];
  }
}

function scheduleRefetch() {
  clearTimeout(refetchTimer);
  refetchTimer = setTimeout(refetch, 150);
}

async function refetch() {
  try {
    const res = await chrome.runtime.sendMessage({ type: 'NOTCH_GET_STATE' });
    if (res) state = res;
  } catch (e) {
    contextInvalidated(e);
  }
  renderAll();
}

// -- Clock interval (the only per-second timer) -------------------------------

function tick() {
  const pomo = moduleNodes.get('pomodoro');
  if (pomo) MODULES.pomodoro.tick(pomo);
}

function startClock() {
  stopClock();
  clockTimer = setInterval(tick, 1000);
}

function stopClock() {
  clearInterval(clockTimer);
  clockTimer = 0;
}

// -- Mount / unmount ----------------------------------------------------------

function mount() {
  if (host) return;

  host = document.createElement('div');
  host.id = 'um-notch';
  host.style.all = 'initial';
  host.style.position = 'fixed';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'none';

  shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = CSS;
  shadow.appendChild(style);

  navEl = document.createElement('nav');
  navEl.className = 'notch';
  navEl.setAttribute('role', 'navigation');
  navEl.setAttribute('aria-label', 'Quick access');
  navEl.setAttribute('tabindex', '0');

  pillEl = el('div', 'pill');
  idleEl = el('span', 'idle');
  dotsEl = el('span', 'dots');
  dotsEl.setAttribute('aria-hidden', 'true');
  pillEl.append(idleEl, dotsEl);

  panelEl = el('div', 'panel');
  const clip = el('div', 'panel__clip');
  modulesEl = el('div', 'modules');
  clip.appendChild(modulesEl);
  panelEl.appendChild(clip);

  navEl.append(pillEl, panelEl);
  shadow.appendChild(navEl);

  tipEl = el('div', 'tip');
  tipEl.setAttribute('role', 'tooltip');
  shadow.appendChild(tipEl);

  document.documentElement.appendChild(host);

  positionHost();
  renderPill();
  wire(navEl);
  startClock();
}

function unmount() {
  stopClock();
  if (host) {
    host.remove();
    host = null;
    shadow = null;
    navEl = null;
    pillEl = null;
    idleEl = null;
    dotsEl = null;
    panelEl = null;
    modulesEl = null;
    tipEl = null;
  }
  moduleNodes.clear();
}

function applyState() {
  if (!settings.enabled) {
    unmount();
    return;
  }
  if (!host) mount();
  positionHost();
  renderAll();
}

// -- Subscription -------------------------------------------------------------

function subscribe() {
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;

      if (changes[SETTINGS_KEY]) {
        settings = { ...settings, ...changes[SETTINGS_KEY].newValue };
        if (!Array.isArray(settings.modules)) settings.modules = DEFAULT_MODULES;
        applyState();
      }

      if (changes[HIDDEN_HOSTS_KEY]) {
        const hidden = Array.isArray(changes[HIDDEN_HOSTS_KEY].newValue)
          ? changes[HIDDEN_HOSTS_KEY].newValue
          : [];
        if (hidden.includes(location.hostname)) unmount();
        else applyState();
      }

      for (const key of Object.keys(changes)) {
        if (MIRROR_KEYS.has(key)) {
          scheduleRefetch();
          break;
        }
      }
    });
  } catch (e) {
    contextInvalidated(e);
  }
}

async function init() {
  if (window !== window.top) return;

  await loadSettings();
  const hidden = await loadHiddenHosts();
  subscribe();

  if (!hidden.includes(location.hostname) && settings.enabled) {
    applyState();
    scheduleRefetch();
  }

  window.addEventListener('focus', scheduleRefetch);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleRefetch();
  });
}

const CSS = `
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

:host {
  position: fixed;
  z-index: 2147483647;
  pointer-events: none;
}

.notch {
  --ink: rgba(255, 255, 255, 0.9);
  --ink-dim: rgba(255, 255, 255, 0.55);
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  font: 600 12px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

:host([data-edge="top"]) .notch { flex-direction: column; }
:host([data-edge="bottom"]) .notch { flex-direction: column-reverse; }
:host([data-edge="left"]) .notch { flex-direction: row; }
:host([data-edge="right"]) .notch { flex-direction: row-reverse; }

/* Collapsed pill */
.pill {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 18px;
  padding: 0 10px;
  background: rgba(12, 12, 14, 0.94);
  border-radius: 6px;
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.08),
    0 2px 8px rgba(0, 0, 0, 0.28);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  cursor: pointer;
}

.idle {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 132px;
  color: var(--ink);
  font: 600 11px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.name {
  max-width: 96px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.grip {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}

.grip i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.5);
}

/* Status dots */
.dots {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.sdot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.sdot--live { background: #22c55e; }
.sdot--tasks { background: #eab308; }

/* Expanded panel */
.panel {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition:
    grid-template-rows 0.24s cubic-bezier(0.23, 1, 0.32, 1),
    opacity 0.2s ease,
    transform 0.24s cubic-bezier(0.23, 1, 0.32, 1);
}

:host([data-edge="top"]) .panel { transform: translateY(-6px); }
:host([data-edge="bottom"]) .panel { transform: translateY(6px); }
:host([data-edge="left"]) .panel { transform: translateX(-6px); }
:host([data-edge="right"]) .panel { transform: translateX(6px); }

.notch[data-open] .panel {
  grid-template-rows: 1fr;
  opacity: 1;
  transform: none;
}

.panel__clip {
  overflow: hidden;
  min-height: 0;
}

.modules {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 300px;
  max-width: min(300px, calc(100vw - 24px));
  padding: 8px;
  background: rgba(12, 12, 14, 0.94);
  border-radius: 16px;
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.07),
    0 4px 14px rgba(0, 0, 0, 0.28);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
}

/* Modules: stagger in on open */
.module {
  opacity: 0;
  transform: translateY(-6px);
  transition:
    opacity 0.18s ease,
    transform 0.18s cubic-bezier(0.23, 1, 0.32, 1);
}

.module[hidden] {
  display: none !important;
}

.notch[data-open] .module {
  opacity: 1;
  transform: none;
  transition-delay: calc(var(--i, 0) * 35ms);
}

/* Date */
.module--date {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 4px 8px;
}

.date__ne {
  color: var(--ink);
  font: 600 13px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.date__en {
  color: var(--ink-dim);
  font: 600 11px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

/* Weather */
.module--weather {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  padding: 4px 8px;
}

.weather__row {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ink);
}

.weather__icon {
  color: #fbbf24;
  flex-shrink: 0;
}

.weather__temp {
  font: 700 16px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.weather__desc,
.weather__city {
  font: 600 11px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: var(--ink-dim);
}

/* Pomodoro */
.module--pomodoro {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 4px 8px;
}

.pomo__time {
  font: 700 18px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.pomo__label {
  font: 600 11px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: var(--ink-dim);
}

/* Top sites */
.module--topsites {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
}

.tile {
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.94);
  flex-shrink: 0;
  text-decoration: none;
  transition: transform 0.12s ease;
}

.tile:hover {
  transform: translateY(-1px);
}

.tile img {
  position: absolute;
  inset: 0;
  margin: auto;
  width: 17px;
  height: 17px;
  object-fit: contain;
  border-radius: 3px;
}

.tile__initial {
  color: #1a1a1a;
  font: 700 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

/* Actions */
.module--actions {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
}

.act {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.08);
  color: var(--ink);
  cursor: pointer;
}

.act:hover {
  background: rgba(255, 255, 255, 0.16);
}

/* Tasks */
.module--tasks {
  padding: 2px 8px;
}

.tasks__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 8px;
  border: 0;
  background: transparent;
  color: var(--ink);
  font: 600 12px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  cursor: pointer;
  padding: 4px 0;
  text-align: left;
}

.tasks__sub {
  color: #eab308;
  font-size: 11px;
}

/* Events */
.module--events {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px;
}

.events__title {
  color: var(--ink);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.events__time {
  color: var(--ink-dim);
  font-size: 11px;
  flex-shrink: 0;
}

/* Bookmarks */
.module--bookmarks {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 2px 8px;
}

.bm {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 0;
  border-radius: 6px;
  text-decoration: none;
  color: var(--ink);
}

.bm:hover {
  background: rgba(255, 255, 255, 0.08);
}

.bm__icon {
  position: relative;
  width: 15px;
  height: 15px;
  object-fit: contain;
  flex-shrink: 0;
}

.bm__initial {
  position: relative;
  width: 15px;
  height: 15px;
  display: grid;
  place-items: center;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.94);
  color: #1a1a1a;
  font: 700 9px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  flex-shrink: 0;
}

.bm__title {
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Focus + interaction */
.tile:focus-visible,
.act:focus-visible,
.tasks__row:focus-visible,
.bm:focus-visible,
.notch:focus-visible {
  outline: 2px solid rgba(255, 255, 255, 0.85);
  outline-offset: 1px;
}

@keyframes notch-shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-2px); }
  75% { transform: translateX(2px); }
}

.act.shake {
  animation: notch-shake 0.3s ease;
}

/* Tooltip */
.tip {
  position: absolute;
  top: calc(100% + 6px);
  transform: translateX(-50%);
  padding: 4px 7px;
  border-radius: 4px;
  pointer-events: none;
  background: rgba(12, 12, 14, 0.96);
  color: #fff;
  font: 600 10px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  white-space: nowrap;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.tip[data-show] {
  opacity: 1;
}

:host([data-edge="bottom"]) .tip {
  bottom: calc(100% + 6px);
  top: auto;
}

/* Reduced motion: no transform/stagger, a simple opacity state. */
@media (prefers-reduced-motion: reduce) {
  .panel,
  .module,
  .tile,
  .tip {
    transition: none !important;
  }
  .panel,
  .module {
    transform: none !important;
  }
  .act {
    animation: none !important;
  }
}
`;

init();
