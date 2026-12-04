/**
 * Notch content script: boot only.
 *
 * Runs in the top frame of every http(s) page. It reads a single
 * chrome.storage.local snapshot, builds the Shadow DOM host, hands rendering to
 * `createNotchView` (notchView.js) and stays out of the way: it owns only the
 * storage read and subscription, the single tick scheduler, fullscreen and
 * visibility handling, and the message sends for user actions.
 *
 * No rendering lives here. All DOM is built in notchView.js.
 *
 * @since 5.3.0 (rewritten as the boot for the strip)
 */

import { createNotchView } from './notchView';
import { DEFAULT_MODULES, DEFAULT_BEHAVIOR } from './notchModel';

// Storage keys mirrored by the app. The content script is bundled separately and
// stays dependency-free, so these are literal strings, not STORAGE_KEYS imports.
const SETTINGS_KEY = 'notch_settings';
const HIDDEN_HOSTS_KEY = 'notch_hidden_hosts';
const PROFILE_META_KEY = 'um_profile_active_meta';
const POMODORO_KEY = 'um_notch_pomodoro';
const TASKS_KEY = 'um_notch_tasks';
const EVENTS_KEY = 'um_notch_events';
const FEED_KEY = 'um_notch_feed';
const FEED_SEEN_KEY = 'um_notch_feed_seen';
const AMBIENT_KEY = 'um_notch_ambient';
const BOOKMARKS_KEY = 'um_notch_bookmarks';
const COUNTDOWN_KEY = 'um_notch_countdown';
const MEDIA_KEY = 'chrome_media_sessions';
const BLOCKED_KEY = 'blocked_sites';
const USAGE_KEY = 'um_daily_usage';

// Every key the single mount read fetches (P1). One round trip, no messages.
const ALL_KEYS = [
  SETTINGS_KEY,
  HIDDEN_HOSTS_KEY,
  PROFILE_META_KEY,
  POMODORO_KEY,
  TASKS_KEY,
  EVENTS_KEY,
  FEED_KEY,
  FEED_SEEN_KEY,
  AMBIENT_KEY,
  BOOKMARKS_KEY,
  COUNTDOWN_KEY,
  MEDIA_KEY,
  BLOCKED_KEY,
  USAGE_KEY,
];

// Mirror keys: a change patches the snapshot in memory (no refetch, P4).
const MIRROR_KEYS = new Set([
  PROFILE_META_KEY,
  POMODORO_KEY,
  TASKS_KEY,
  EVENTS_KEY,
  FEED_KEY,
  FEED_SEEN_KEY,
  AMBIENT_KEY,
  BOOKMARKS_KEY,
  COUNTDOWN_KEY,
  MEDIA_KEY,
  BLOCKED_KEY,
  USAGE_KEY,
]);

const DEV = import.meta.env.MODE !== 'production';
const bootStart = performance.now();

let stored = {};
let settings = { enabled: true, position: 'top', modules: DEFAULT_MODULES, options: {}, behavior: DEFAULT_BEHAVIOR };
let hiddenHosts = [];
let snapshot = {
  meta: null,
  pomodoro: null,
  tasks: { pending: 0, dueSoon: 0, overdue: 0, top: [] },
  events: [],
  feed: [],
  feedSeenAt: 0,
  media: null,
  budget: null,
  date: { en: '', ne: '' },
  weather: null,
  topSites: [],
  bookmarks: [],
  countdown: null,
};

let host = null;
let shadow = null;
let view = null;
let now = Date.now();
let currentView = 'rest';
let tickTimer = 0;
let msgCount = 0;

function contextInvalidated(e) {
  return !!e && String(e?.message ?? '').includes('Extension context invalidated');
}

function extractDomain(hostname) {
  return String(hostname || '').toLowerCase().replace(/^www\./, '');
}

function currentHost() {
  return extractDomain(location.hostname);
}

function normalizeSettings(raw) {
  const s = raw || {};
  return {
    enabled: s.enabled !== false,
    position: s.position === 'bottom' || s.position === 'left' || s.position === 'right' ? s.position : 'top',
    modules: Array.isArray(s.modules) && s.modules.length ? s.modules : DEFAULT_MODULES,
    options: s.options || {},
    behavior: { ...DEFAULT_BEHAVIOR, ...(s.behavior || {}) },
  };
}

function viewSettings() {
  return {
    position: settings.position,
    modules: settings.modules,
    options: settings.options,
    behavior: settings.behavior,
  };
}

function mapPomodoro(raw) {
  if (!raw || raw.running !== true || raw.endTime == null) return null;
  return {
    endTime: raw.endTime,
    duration: raw.duration ?? 0,
    sessionType: raw.sessionType ?? 'focus',
  };
}

function mapMedia(sessions) {
  const top = (Array.isArray(sessions) ? sessions : [])[0];
  if (!top) return null;
  return {
    title: top.title ?? null,
    artist: top.artist ?? null,
    playing: top.playbackState === 'playing',
    tabId: top.tabId ?? null,
  };
}

function mapBudget(blockedRaw, usageRaw, hostname) {
  if (!hostname) return null;
  const blocked = Array.isArray(blockedRaw) ? blockedRaw : [];
  const entry = blocked.find((s) => s && extractDomain(s.domain) === hostname && Number(s.dailyLimitMinutes) > 0);
  if (!entry) return null;
  const usage = usageRaw && typeof usageRaw === 'object' ? usageRaw : {};
  const used = usage[entry.domain] || usage[hostname];
  return {
    host: hostname,
    limitMin: Number(entry.dailyLimitMinutes),
    usedMs: typeof used?.usedMs === 'number' ? used.usedMs : 0,
  };
}

/** Map the raw storage read into the snapshot shape the view expects. */
function mapSnapshot(raw) {
  const s = raw || {};
  const ambient = s[AMBIENT_KEY] && typeof s[AMBIENT_KEY] === 'object' ? s[AMBIENT_KEY] : {};
  const hostname = currentHost();

  return {
    meta: s[PROFILE_META_KEY] ?? null,
    pomodoro: mapPomodoro(s[POMODORO_KEY]),
    tasks: s[TASKS_KEY] ?? { pending: 0, dueSoon: 0, overdue: 0, top: [] },
    events: Array.isArray(s[EVENTS_KEY]) ? s[EVENTS_KEY] : [],
    feed: Array.isArray(s[FEED_KEY]) ? s[FEED_KEY] : [],
    feedSeenAt: typeof s[FEED_SEEN_KEY] === 'number' ? s[FEED_SEEN_KEY] : 0,
    media: mapMedia(s[MEDIA_KEY]),
    budget: mapBudget(s[BLOCKED_KEY], s[USAGE_KEY], hostname),
    date: ambient.date ?? { en: '', ne: '' },
    weather: ambient.weather ?? null,
    topSites: (Array.isArray(ambient.topSites) ? ambient.topSites : []).filter((t) => extractDomain(t.host) !== hostname),
    bookmarks: Array.isArray(s[BOOKMARKS_KEY]) ? s[BOOKMARKS_KEY] : [],
    countdown: s[COUNTDOWN_KEY] ?? null,
  };
}

// -- Message sends ------------------------------------------------------------

function bumpMsgs() {
  msgCount += 1;
  if (DEV && host) host.setAttribute('data-msgs', String(msgCount));
}

async function sendNotchAction(action) {
  bumpMsgs();
  try {
    const res = await chrome.runtime.sendMessage({ type: 'NOTCH_ACTION', action });
    return res?.ok === true;
  } catch (e) {
    contextInvalidated(e);
    return false;
  }
}

async function sendMediaAction(action) {
  bumpMsgs();
  try {
    await chrome.runtime.sendMessage({
      type: 'CHROME_MEDIA_ACTION',
      action,
      tabId: snapshot.media?.tabId ?? null,
    });
  } catch (e) {
    contextInvalidated(e);
  }
}

async function markSeen() {
  try {
    await chrome.storage.local.set({ [FEED_SEEN_KEY]: Date.now() });
  } catch (e) {
    contextInvalidated(e);
  }
}

function openSettings() {
  try {
    chrome.tabs.create({ url: chrome.runtime.getURL('entries/index.html') });
  } catch (e) {
    contextInvalidated(e);
  }
}

async function hideOnSite() {
  try {
    const res = await chrome.storage.local.get(HIDDEN_HOSTS_KEY);
    const current = Array.isArray(res?.[HIDDEN_HOSTS_KEY]) ? res[HIDDEN_HOSTS_KEY] : [];
    if (!current.includes(location.hostname)) {
      current.push(location.hostname);
      await chrome.storage.local.set({ [HIDDEN_HOSTS_KEY]: current });
    }
  } catch (e) {
    contextInvalidated(e);
  }
  unmount();
}

/** The view's action callback: maps user intent to messages or storage writes. */
async function handleAction(msg) {
  const type = msg?.type;
  const action = msg?.action;
  switch (type) {
    case 'save':
    case 'watch':
      return sendNotchAction(type);
    case 'hide':
      await hideOnSite();
      return true;
    case 'media':
      await sendMediaAction(action);
      return true;
    case 'markSeen':
      await markSeen();
      return true;
    case 'openSettings':
      openSettings();
      return true;
    default:
      return true;
  }
}

// -- Tick scheduler (P5) ------------------------------------------------------

function tickIntervalMs() {
  if (document.hidden) return 0;
  const t = Date.now();
  const pomoLive = !!(snapshot.pomodoro && snapshot.pomodoro.endTime > t);
  const countdownLive = !!(snapshot.countdown && snapshot.countdown.targetMs > t);
  if (pomoLive || countdownLive) return 1000;
  if (currentView !== 'rest') return 30000;
  return 0;
}

function scheduleTick() {
  clearInterval(tickTimer);
  tickTimer = 0;
  const interval = tickIntervalMs();
  if (interval > 0) {
    tickTimer = setInterval(() => {
      now = Date.now();
      if (view) view.update({ now });
    }, interval);
  }
}

function onViewChange(v) {
  currentView = v;
  scheduleTick();
}

// -- Mount / unmount ----------------------------------------------------------

function mount() {
  if (view) return;
  const hostEl = document.createElement('div');
  hostEl.id = 'um-notch';
  hostEl.style.all = 'initial';
  hostEl.style.position = 'fixed';
  hostEl.style.top = '0';
  hostEl.style.left = '0';
  hostEl.style.right = '0';
  hostEl.style.bottom = '0';
  hostEl.style.zIndex = '2147483647';
  hostEl.style.pointerEvents = 'none';
  shadow = hostEl.attachShadow({ mode: 'open' });
  host = hostEl;
  document.documentElement.appendChild(hostEl);

  view = createNotchView({
    root: shadow,
    mode: 'live',
    now,
    snapshot,
    settings: viewSettings(),
    host: currentHost(),
    onAction: handleAction,
    onViewChange,
  });

  if (DEV) {
    hostEl.setAttribute('data-mount-ms', String(Math.round(performance.now() - bootStart)));
  }
  scheduleTick();
}

function unmount() {
  clearInterval(tickTimer);
  tickTimer = 0;
  if (view) {
    view.destroy();
    view = null;
  }
  if (host) {
    host.remove();
    host = null;
    shadow = null;
  }
  currentView = 'rest';
}

function ensureMounted() {
  if (view) return;
  if (!settings.enabled) return;
  if (hiddenHosts.includes(location.hostname)) return;
  mount();
}

// -- Storage subscription (P4) ------------------------------------------------

function onStorageChanged(changes, area) {
  if (area !== 'local') return;
  try {
    let unmounted = false;

    if (changes[SETTINGS_KEY]) {
      settings = normalizeSettings(changes[SETTINGS_KEY].newValue);
      if (!settings.enabled) {
        unmount();
        unmounted = true;
      } else {
        ensureMounted();
        if (view) {
          view.update({ settings: viewSettings() });
          scheduleTick();
        }
      }
    }

    if (!unmounted && changes[HIDDEN_HOSTS_KEY]) {
      hiddenHosts = Array.isArray(changes[HIDDEN_HOSTS_KEY].newValue)
        ? changes[HIDDEN_HOSTS_KEY].newValue
        : [];
      if (hiddenHosts.includes(location.hostname)) {
        unmount();
        unmounted = true;
      } else {
        ensureMounted();
      }
    }

    if (unmounted) return;

    let mirrorDirty = false;
    for (const key of MIRROR_KEYS) {
      if (changes[key]) {
        stored[key] = changes[key].newValue;
        mirrorDirty = true;
      }
    }
    if (mirrorDirty) {
      snapshot = mapSnapshot(stored);
      if (view) {
        view.update({ snapshot });
        scheduleTick();
      }
    }
  } catch (e) {
    contextInvalidated(e);
  }
}

function subscribe() {
  try {
    chrome.storage.onChanged.addListener(onStorageChanged);
  } catch (e) {
    contextInvalidated(e);
  }
}

// -- Page listeners -----------------------------------------------------------

function addPageListeners() {
  document.addEventListener('visibilitychange', () => {
    now = Date.now();
    if (view) view.update({ now });
    scheduleTick();
  });
  document.addEventListener('fullscreenchange', () => {
    if (host) host.style.display = document.fullscreenElement ? 'none' : '';
    scheduleTick();
  });
}

// -- Boot ---------------------------------------------------------------------

async function init() {
  if (window !== window.top) return;
  try {
    stored = await chrome.storage.local.get(ALL_KEYS);
    settings = normalizeSettings(stored[SETTINGS_KEY]);
    hiddenHosts = Array.isArray(stored[HIDDEN_HOSTS_KEY]) ? stored[HIDDEN_HOSTS_KEY] : [];
    snapshot = mapSnapshot(stored);
    now = Date.now();
    subscribe();
    addPageListeners();
    if (settings.enabled && !hiddenHosts.includes(location.hostname)) {
      mount();
    }
  } catch (e) {
    contextInvalidated(e);
  }
}

function scheduleBoot() {
  if (window.requestIdleCallback) {
    window.requestIdleCallback(init, { timeout: 200 });
  } else {
    setTimeout(init, 0);
  }
}

if (window === window.top) scheduleBoot();
