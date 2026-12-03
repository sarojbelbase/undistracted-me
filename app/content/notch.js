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
 * Collapsed it is a small black pill: the active profile identity (accent dot
 * plus name) or a three-dot grip, with tiny status dots on the right edge.
 * Hover, keyboard focus or (on touch) a tap opens an accordion panel that
 * renders the enabled modules in `notch_settings.modules` order.
 *
 * @since 5.2.0 (rewritten as the modular Notch Hub)
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

// Filled 16x16 glyph paths from react-bootstrap-icons 1.11.6 (MIT). The content
// script cannot import the icon package, so they are pasted here and built with
// createElementNS (never innerHTML).
const P_BOOKMARK_FILL =
  'M2 2v13.5a.5.5 0 0 0 .74.439L8 13.069l5.26 2.87A.5.5 0 0 0 14 15.5V2a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2';
const P_BINOCULARS_FILL =
  'M4.5 1A1.5 1.5 0 0 0 3 2.5V3h4v-.5A1.5 1.5 0 0 0 5.5 1zM7 4v1h2V4h4v.882a.5.5 0 0 0 .276.447l.895.447A1.5 1.5 0 0 1 15 7.118V13H9v-1.5a.5.5 0 0 1 .146-.354l.854-.853V9.5a.5.5 0 0 0-.5-.5h-3a.5.5 0 0 0-.5.5v.793l.854.853A.5.5 0 0 1 7 11.5V13H1V7.118a1.5 1.5 0 0 1 .83-1.342l.894-.447A.5.5 0 0 0 3 4.882V4zM1 14v.5A1.5 1.5 0 0 0 2.5 16h3A1.5 1.5 0 0 0 7 14.5V14zm8 0v.5a1.5 1.5 0 0 0 1.5 1.5h3a1.5 1.5 0 0 0 1.5-1.5V14zm4-11H9v-.5A1.5 1.5 0 0 1 10.5 1h1A1.5 1.5 0 0 1 13 2.5z';
const P_EYE_SLASH_A =
  'm10.79 12.912-1.614-1.615a3.5 3.5 0 0 1-4.474-4.474l-2.06-2.06C.938 6.278 0 8 0 8s3 5.5 8 5.5a7 7 0 0 0 2.79-.588M5.21 3.088A7 7 0 0 1 8 2.5c5 0 8 5.5 8 5.5s-.939 1.721-2.641 3.238l-2.062-2.062a3.5 3.5 0 0 0-4.474-4.474z';
const P_EYE_SLASH_B =
  'M5.525 7.646a2.5 2.5 0 0 0 2.829 2.829zm4.95.708-2.829-2.83a2.5 2.5 0 0 1 2.829 2.829zm3.171 6-12-12 .708-.708 12 12z';
const P_CHECK_LG =
  'M12.736 3.97a.733.733 0 0 1 1.047 0c.286.289.29.756.01 1.05L7.88 12.01a.733.733 0 0 1-1.065.02L3.217 8.384a.757.757 0 0 1 0-1.06.733.733 0 0 1 1.047 0l3.052 3.093 5.4-6.425z';

// Weather glyph paths (WMO code mapping mirrors app/widgets/weather/utils.jsx).
const P_SUN_FILL =
  'M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M8 0a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 0m0 13a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 13m8-5a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1 0-1h2a.5.5 0 0 1 .5.5M3 8a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1 0-1h2A.5.5 0 0 1 3 8m10.657-5.657a.5.5 0 0 1 0 .707l-1.414 1.415a.5.5 0 1 1-.707-.708l1.414-1.414a.5.5 0 0 1 .707 0m-9.193 9.193a.5.5 0 0 1 0 .707L3.05 13.657a.5.5 0 0 1-.707-.707l1.414-1.414a.5.5 0 0 1 .707 0m9.193 2.121a.5.5 0 0 1-.707 0l-1.414-1.414a.5.5 0 0 1 .707-.707l1.414 1.414a.5.5 0 0 1 0 .707M4.464 4.465a.5.5 0 0 1-.707 0L2.343 3.05a.5.5 0 1 1 .707-.707l1.414 1.414a.5.5 0 0 1 0 .708';
const P_MOON_FILL =
  'M6 .278a.77.77 0 0 1 .08.858 7.2 7.2 0 0 0-.878 3.46c0 4.021 3.278 7.277 7.318 7.277q.792-.001 1.533-.16a.79.79 0 0 1 .81.316.73.73 0 0 1-.031.893A8.35 8.35 0 0 1 8.344 16C3.734 16 0 12.286 0 7.71 0 4.266 2.114 1.312 5.124.06A.75.75 0 0 1 6 .278';
const P_CLOUD_SUN_FILL = [
  'M11.473 11a4.5 4.5 0 0 0-8.72-.99A3 3 0 0 0 3 16h8.5a2.5 2.5 0 0 0 0-5z',
  'M10.5 1.5a.5.5 0 0 0-1 0v1a.5.5 0 0 0 1 0zm3.743 1.964a.5.5 0 1 0-.707-.707l-.708.707a.5.5 0 0 0 .708.708zm-7.779-.707a.5.5 0 0 0-.707.707l.707.708a.5.5 0 1 0 .708-.708zm1.734 3.374a2 2 0 1 1 3.296 2.198q.3.423.516.898a3 3 0 1 0-4.84-3.225q.529.017 1.028.129m4.484 4.074c.6.215 1.125.59 1.522 1.072a.5.5 0 0 0 .039-.742l-.707-.707a.5.5 0 0 0-.854.377M14.5 6.5a.5.5 0 0 0 0 1h1a.5.5 0 0 0 0-1z',
];
const P_CLOUD_FILL =
  'M4.406 3.342A5.53 5.53 0 0 1 8 2c2.69 0 4.923 2 5.166 4.579C14.758 6.804 16 8.137 16 9.773 16 11.569 14.502 13 12.687 13H3.781C1.708 13 0 11.366 0 9.318c0-1.763 1.266-3.223 2.942-3.593.143-.863.698-1.723 1.464-2.383';
const P_CLOUD_FOG_FILL =
  'M3 13.5a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5m0 2a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5m10.405-9.473a5.001 5.001 0 0 0-9.499-1.004A3.5 3.5 0 1 0 3.5 12H13a3 3 0 0 0 .405-5.973';
const P_CLOUD_DRIZZLE_FILL =
  'M4.158 12.025a.5.5 0 0 1 .316.633l-.5 1.5a.5.5 0 0 1-.948-.316l.5-1.5a.5.5 0 0 1 .632-.317m6 0a.5.5 0 0 1 .316.633l-.5 1.5a.5.5 0 0 1-.948-.316l.5-1.5a.5.5 0 0 1 .632-.317m-3.5 1.5a.5.5 0 0 1 .316.633l-.5 1.5a.5.5 0 0 1-.948-.316l.5-1.5a.5.5 0 0 1 .632-.317m6 0a.5.5 0 0 1 .316.633l-.5 1.5a.5.5 0 1 1-.948-.316l.5-1.5a.5.5 0 0 1 .632-.317m.747-8.498a5.001 5.001 0 0 0-9.499-1.004A3.5 3.5 0 1 0 3.5 11H13a3 3 0 0 0 .405-5.973';
const P_CLOUD_RAIN_FILL =
  'M4.158 12.025a.5.5 0 0 1 .316.633l-.5 1.5a.5.5 0 1 1-.948-.316l.5-1.5a.5.5 0 0 1 .632-.317m3 0a.5.5 0 0 1 .316.633l-1 3a.5.5 0 1 1-.948-.316l1-3a.5.5 0 0 1 .632-.317m3 0a.5.5 0 0 1 .316.633l-.5 1.5a.5.5 0 1 1-.948-.316l.5-1.5a.5.5 0 0 1 .632-.317m3 0a.5.5 0 0 1 .316.633l-1 3a.5.5 0 1 1-.948-.316l1-3a.5.5 0 0 1 .632-.317m.247-6.998a5.001 5.001 0 0 0-9.499-1.004A3.5 3.5 0 1 0 3.5 11H13a3 3 0 0 0 .405-5.973';
const P_CLOUD_RAIN_HEAVY_FILL =
  'M4.176 11.032a.5.5 0 0 1 .292.643l-1.5 4a.5.5 0 0 1-.936-.35l1.5-4a.5.5 0 0 1 .644-.293m3 0a.5.5 0 0 1 .292.643l-1.5 4a.5.5 0 0 1-.936-.35l1.5-4a.5.5 0 0 1 .644-.293m3 0a.5.5 0 0 1 .292.643l-1.5 4a.5.5 0 0 1-.936-.35l1.5-4a.5.5 0 0 1 .644-.293m3 0a.5.5 0 0 1 .292.643l-1.5 4a.5.5 0 0 1-.936-.35l1.5-4a.5.5 0 0 1 .644-.293m.229-7.005a5.001 5.001 0 0 0-9.499-1.004A3.5 3.5 0 1 0 3.5 10H13a3 3 0 0 0 .405-5.973';
const P_CLOUD_SNOW_FILL =
  'M2.625 11.5a.25.25 0 0 1 .25.25v.57l.501-.287a.25.25 0 0 1 .248.434l-.495.283.495.283a.25.25 0 0 1-.248.434l-.501-.286v.569a.25.25 0 1 1-.5 0v-.57l-.501.287a.25.25 0 0 1-.248-.434l.495-.283-.495-.283a.25.25 0 0 1 .248-.434l.501.286v-.569a.25.25 0 0 1 .25-.25m2.75 2a.25.25 0 0 1 .25.25v.57l.5-.287a.25.25 0 0 1 .249.434l-.495.283.495.283a.25.25 0 0 1-.248.434l-.501-.286v.569a.25.25 0 1 1-.5 0v-.57l-.501.287a.25.25 0 0 1-.248-.434l.495-.283-.495-.283a.25.25 0 0 1 .248-.434l.501.286v-.569a.25.25 0 0 1 .25-.25m5.5 0a.25.25 0 0 1 .25.25v.57l.5-.287a.25.25 0 0 1 .249.434l-.495.283.495.283a.25.25 0 0 1-.248.434l-.501-.286v.569a.25.25 0 0 1-.5 0v-.57l-.501.287a.25.25 0 0 1-.248-.434l.495-.283-.495-.283a.25.25 0 0 1 .248-.434l.501.286v-.569a.25.25 0 0 1 .25-.25m-2.75-2a.25.25 0 0 1 .25.25v.57l.5-.287a.25.25 0 0 1 .249.434l-.495.283.495.283a.25.25 0 0 1-.248.434l-.501-.286v.569a.25.25 0 1 1-.5 0v-.57l-.501.287a.25.25 0 0 1-.248-.434l.495-.283-.495-.283a.25.25 0 0 1 .248-.434l.501.286v-.569a.25.25 0 0 1 .25-.25m5.5 0a.25.25 0 0 1 .25.25v.57l.5-.287a.25.25 0 0 1 .249.434l-.495.283.495.283a.25.25 0 0 1-.248.434l-.501-.286v.569a.25.25 0 0 1-.5 0v-.57l-.501.287a.25.25 0 1 1-.248-.434l.495-.283-.495-.283a.25.25 0 0 1 .248-.434l.501.286v-.569a.25.25 0 0 1 .25-.25m-.22-7.223a5.001 5.001 0 0 0-9.499-1.004A3.5 3.5 0 1 0 3.5 10.25H13a3 3 0 0 0 .405-5.973';
const P_CLOUD_LIGHTNING_FILL =
  'M7.053 11.276A.5.5 0 0 1 7.5 11h1a.5.5 0 0 1 .474.658l-.28.842H9.5a.5.5 0 0 1 .39.812l-2 2.5a.5.5 0 0 1-.875-.433L7.36 14H6.5a.5.5 0 0 1-.447-.724zm6.352-7.249a5.001 5.001 0 0 0-9.499-1.004A3.5 3.5 0 1 0 3.5 10H13a3 3 0 0 0 .405-5.973';

const GLYPHS = {
  save: [P_BOOKMARK_FILL],
  watch: [P_BINOCULARS_FILL],
  hide: [P_EYE_SLASH_A, P_EYE_SLASH_B],
  done: [P_CHECK_LG],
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
  'clock',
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

function fmtClock(h, m) {
  const hh = h == null ? '--' : String(h).padStart(2, '0');
  const mm = m == null ? '--' : String(m).padStart(2, '0');
  return `${hh}:${mm}`;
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
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths ?? []) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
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
  if (c === 0) paths = isDay ? [P_SUN_FILL] : [P_MOON_FILL];
  else if (c <= 2) paths = P_CLOUD_SUN_FILL;
  else if (c === 3) paths = [P_CLOUD_FILL];
  else if (c === 45 || c === 48) paths = [P_CLOUD_FOG_FILL];
  else if (c >= 51 && c <= 57) paths = [P_CLOUD_DRIZZLE_FILL];
  else if (c >= 61 && c <= 67) paths = [P_CLOUD_RAIN_FILL];
  else if (c >= 71 && c <= 77) paths = [P_CLOUD_SNOW_FILL];
  else if (c >= 80 && c <= 82) paths = [P_CLOUD_RAIN_HEAVY_FILL];
  else if (c >= 85 && c <= 86) paths = [P_CLOUD_SNOW_FILL];
  else if (c >= 95) paths = [P_CLOUD_LIGHTNING_FILL];
  else paths = [P_CLOUD_FILL];
  return makeSvg(paths, 14);
}

// -- Module registry ----------------------------------------------------------
// Each module is id -> { mount(state) -> node, update(node, state) }.
// `mount` builds the node and paints it; `update` re-paints in place on every
// refetch. The optional `tick(node)` runs once per second from the shell's
// single clock interval (no per-module setInterval).

function mountClock(state) {
  const root = el('div', 'module module--clock');
  root.append(
    el('span', 'clock__time'),
    el('span', 'clock__date'),
    el('span', 'clock__date clock__date--ne'),
  );
  updateClock(root, state);
  return root;
}

function updateClock(node, state) {
  const t = state.time ?? {};
  node.querySelector('.clock__time').textContent = fmtClock(t.h, t.m);
  node.querySelector('.clock__date').textContent = state.date?.en ?? '';
  node.querySelector('.clock__date--ne').textContent = state.date?.ne ?? '';
}

function tickClock(node) {
  const d = new Date();
  node.querySelector('.clock__time').textContent = fmtClock(d.getHours(), d.getMinutes());
}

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

const MODULES = {
  clock: { mount: mountClock, update: updateClock, tick: tickClock },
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
    navEl.style.setProperty('--accent', state.meta.accent || '#fff');
    const dot = el('span', 'dot dot--profile');
    dot.setAttribute('aria-hidden', 'true');
    const name = el('span', 'name');
    name.textContent = state.meta.name;
    idleEl.append(dot, name);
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
  const clock = moduleNodes.get('clock');
  if (clock) MODULES.clock.tick(clock);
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
  gap: 8px;
  height: 26px;
  padding: 0 12px;
  background: rgba(12, 12, 14, 0.94);
  border-radius: 14px;
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.07),
    0 4px 14px rgba(0, 0, 0, 0.28);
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

.dot--profile {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent, #fff);
  flex-shrink: 0;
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

/* Clock */
.module--clock {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 4px 8px;
}

.clock__time {
  font: 700 30px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.5px;
}

.clock__date {
  font: 600 12px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: var(--ink-dim);
}

.clock__date--ne {
  font-size: 11px;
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
