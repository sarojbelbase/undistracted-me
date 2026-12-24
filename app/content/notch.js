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

import { DEFAULT_MODULES, DEFAULT_BEHAVIOR, BREAK_STALE_MS } from '../constants/notch';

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
const FOLDERS_KEY = 'pocket:folders';
const THEME_KEY = 'um_notch_theme';
const WATCHES_KEY = 'watcher:items';
const LOOKAWAY_DUE_KEY = 'lookaway_due';
const LOOKAWAY_SHOWN_KEY = 'lookaway_shown_at';
const LOOKAWAY_SNOOZE_KEY = 'lookaway_snooze_until';

// Mirror keys: a change patches the snapshot in memory (no refetch, P4).
const MIRROR_KEYS = [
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
  FOLDERS_KEY,
  THEME_KEY,
  WATCHES_KEY,
  LOOKAWAY_DUE_KEY,
  LOOKAWAY_SHOWN_KEY,
  LOOKAWAY_SNOOZE_KEY,
];

// Every key the single mount read fetches (P1). One round trip, no messages.
const ALL_KEYS = [SETTINGS_KEY, HIDDEN_HOSTS_KEY, ...MIRROR_KEYS];

const MAX_FEED = 5;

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
  folders: [],
  block: null,
  watches: [],
  rain: 'idle',
  theme: null,
  lookaway: null,
};

let host = null;
let shadow = null;
let view = null;
let now = Date.now();
let currentView = 'rest';
let tickTimer = 0;
let msgCount = 0;
let rainState = 'idle';
let hiding = false; // hidden here, with its undo still on offer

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
    // 'sw' = started from a website and not yet picked up by a new tab, so the
    // notch may end it. Anything else is owned by the app.
    owner: raw.owner ?? 'app',
    id: raw.id ?? null,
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

/** The block that runs on this site right now, and when it ends (null: not by itself). */
function mapBlock(raw, hostname) {
  const on = (Array.isArray(raw) ? raw : []).find((s) => s?.domain
    && (hostname === s.domain || hostname.endsWith(`.${s.domain}`))
    && (s.infinite === true || s.blockedUntil > Date.now()));
  return on ? { until: on.infinite ? null : on.blockedUntil } : null;
}

/** What Page Watcher looks at on this site. */
function mapWatches(raw, hostname) {
  return (Array.isArray(raw) ? raw : [])
    .filter((w) => w?.url && w.enabled !== false && extractDomain(w.url.split('/')[2]) === hostname)
    .map((w) => ({ id: w.id, url: w.url.split('#')[0], lastCheckedAt: w.lastCheckedAt ?? null }));
}

/** The app's resolved light/dark and accent, or null until the app has written it. */
function mapTheme(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null);
  return { dark: raw.dark !== false, accent: hex(raw.accent), fg: hex(raw.fg) };
}

/**
 * A break the browser owes you: the worker's due flag, unless it is stale or you
 * snoozed. `shownAt` is stamped by the first tab that showed it, so every tab
 * counts down the same minute.
 */
function mapLookAway(s) {
  const due = s[LOOKAWAY_DUE_KEY];
  const t = Date.now();
  if (typeof due !== 'number' || t - due > BREAK_STALE_MS) return null;
  if (Number(s[LOOKAWAY_SNOOZE_KEY]) > t) return null;
  const shown = s[LOOKAWAY_SHOWN_KEY];
  return { dueAt: due, shownAt: typeof shown === 'number' && shown >= due ? shown : null };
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
    folders: s[FOLDERS_KEY] ?? [],
    block: mapBlock(s[BLOCKED_KEY], hostname),
    watches: mapWatches(s[WATCHES_KEY], hostname),
    rain: rainState,
    theme: mapTheme(s[THEME_KEY]),
    lookaway: mapLookAway(s),
  };
}

// -- Message sends ------------------------------------------------------------

function bumpMsgs() {
  msgCount += 1;
  if (DEV && host) host.setAttribute('data-msgs', String(msgCount));
}

/** Why something did not work. After an update this page still runs the old script. */
function failure(e) {
  return { ok: false, ...((contextInvalidated(e) || !chrome.runtime?.id) && { reason: 'reload' }) };
}

/** The worker answers `{ ok, reason, ...facts }`. */
async function send(message) {
  bumpMsgs();
  try {
    return (await chrome.runtime.sendMessage(message)) ?? { ok: false };
  } catch (e) {
    return failure(e);
  }
}

const sendNotchAction = (payload) => send({ type: 'NOTCH_ACTION', ...payload });

/** Change one stored value: `fn` gets what is there now. */
async function patchStorage(key, fn) {
  try {
    const { [key]: value } = await chrome.storage.local.get(key);
    await chrome.storage.local.set({ [key]: fn(value) });
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}

const listOf = (value) => (Array.isArray(value) ? value : []);

/** `id` clears one alert, none clears all. `restore` puts back what was cleared. */
function changeFeed(action, { id, feed }) {
  if (action === 'restore') {
    return patchStorage(FEED_KEY, (now) => {
      const here = listOf(now);
      const back = listOf(feed).filter((f) => !here.some((h) => h.id === f.id));
      return [...here, ...back].sort((a, b) => b.at - a.at).slice(0, MAX_FEED);
    });
  }
  return patchStorage(FEED_KEY, (now) => (id ? listOf(now).filter((f) => f.id !== id) : []));
}

// Hiding is saved at once, but this tab keeps the undo for a moment and only then
// takes the notch away (`leave`).
async function hideOnSite() {
  hiding = true;
  const res = await patchStorage(HIDDEN_HOSTS_KEY, (now) => [...new Set([...listOf(now), location.hostname])]);
  if (!res.ok) hiding = false;
  return res;
}

function leave() {
  hiding = false;
  unmount();
  return true;
}

async function showOnSite() {
  const res = await patchStorage(HIDDEN_HOSTS_KEY, (now) => listOf(now).filter((h) => h !== location.hostname));
  hiding = false;
  return res;
}

/** Plain http pages have no clipboard API, so a hidden field and the old command stand in. */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.style.cssText = 'position:fixed;opacity:0';
    const active = shadow.activeElement;
    shadow.append(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    active?.focus({ preventScroll: true });
    return ok;
  }
}

// -- Look Away ----------------------------------------------------------------
// One break, one owner: whichever tab you act in resolves it for every tab. The
// due flag is the single source of truth, so clearing it removes the break
// everywhere (other windows, the new tab page overlay) at once.

async function resolveBreak(action, msg) {
  try {
    if (action === 'shown') {
      await chrome.storage.local.set({ [LOOKAWAY_SHOWN_KEY]: Number(msg.at) || Date.now() });
      return true;
    }
    const at = Date.now();
    if (action === 'snooze') {
      const mins = Number(msg.mins);
      if (!Number.isFinite(mins) || mins < 1 || mins > 120) return false;
      await chrome.storage.local.set({ [LOOKAWAY_SNOOZE_KEY]: at + mins * 60000 });
    }
    await chrome.storage.local.remove([LOOKAWAY_DUE_KEY, LOOKAWAY_SHOWN_KEY]);
  } catch (e) {
    contextInvalidated(e);
    return false;
  }
  return true;
}

// -- Rain ---------------------------------------------------------------------
// Same ambient loop as Focus Mode. The service worker resolves the URL (a page's
// CSP can block our own fetch) and the page plays it. A strict `media-src` can
// still refuse the audio: the notch then says so, never a silent failure.

let rainAudio = null;
let rainFade = 0;
let rainUrl = '';
let rainErrTimer = 0;

function setRainState(next) {
  if (rainState === next) return;
  rainState = next;
  snapshot = { ...snapshot, rain: rainState };
  if (view) view.update({ snapshot });
}

function fadeRain(audio, to, ms, done) {
  clearInterval(rainFade);
  const from = audio.volume;
  const t0 = performance.now();
  rainFade = setInterval(() => {
    const t = Math.min(1, (performance.now() - t0) / ms);
    audio.volume = Math.max(0, Math.min(1, from + (to - from) * t));
    if (t >= 1) {
      clearInterval(rainFade);
      if (done) done();
    }
  }, 50);
}

async function resolveRainUrl() {
  if (rainUrl) return rainUrl;
  const res = await send({ type: 'NOTCH_RAIN_URL' });
  rainUrl = typeof res?.url === 'string' ? res.url : '';
  return rainUrl;
}

/** `why`: offline, site (the page refuses the sound) or error. */
function failRain(why) {
  if (rainAudio) {
    rainAudio.pause();
    rainAudio = null;
  }
  setRainState(navigator.onLine === false ? 'offline' : why);
  clearTimeout(rainErrTimer);
  rainErrTimer = setTimeout(() => setRainState('idle'), 4000);
}

async function playRain() {
  if (rainState === 'playing' || rainState === 'loading') return true;
  clearTimeout(rainErrTimer);
  setRainState('loading');
  const url = await resolveRainUrl();
  if (!url) {
    failRain('error');
    return false;
  }
  try {
    if (!rainAudio) {
      rainAudio = new Audio(url);
      rainAudio.loop = true;
      rainAudio.addEventListener('error', () => failRain('site'));
    }
    rainAudio.volume = 0;
    await rainAudio.play();
    setRainState('playing');
    fadeRain(rainAudio, 1, 1500);
    return true;
  } catch {
    failRain('site');
    return false;
  }
}

function pauseRain() {
  clearTimeout(rainErrTimer);
  const audio = rainAudio;
  setRainState('idle');
  if (!audio) return true;
  fadeRain(audio, 0, 600, () => audio.pause());
  return true;
}

function stopRain() {
  clearInterval(rainFade);
  clearTimeout(rainErrTimer);
  if (rainAudio) {
    rainAudio.pause();
    rainAudio = null;
  }
  rainState = 'idle';
}

// -- Element picker -----------------------------------------------------------
// "Watch > Pick an element" injects a click-capture overlay into the page. The
// notch steps aside while it is active so it can neither be picked nor in the way.

function hideWhilePicking() {
  if (!host) return;
  host.style.display = 'none';
  const started = Date.now();
  const timer = setInterval(() => {
    // `__umSelectorActive` is set by the injected picker in this same isolated world.
    if (window.__umSelectorActive !== true && Date.now() - started > 600 || Date.now() - started > 120000) {
      clearInterval(timer);
      if (host && !document.fullscreenElement) host.style.display = '';
    }
  }, 300);
}

/** The view's action callback: maps what you did to a message or a storage write. */
async function handleAction(msg) {
  const { type, action } = msg ?? {};
  switch (type) {
    case 'save':
      return sendNotchAction(action === 'undo' ? { action: 'save-undo', id: msg.id } : {
        action: 'save',
        target: msg.target === 'selection' ? 'selection' : 'page',
        folderId: typeof msg.folderId === 'string' ? msg.folderId : null,
        selectionText: msg.target === 'selection' ? String(msg.selectionText || '') : undefined,
      });
    case 'watch': {
      if (action === 'stop') return sendNotchAction({ action: 'watch-stop', id: msg.id });
      const res = await sendNotchAction({ action: 'watch', target: msg.target });
      if (res.ok && msg.target === 'element') hideWhilePicking();
      return res;
    }
    case 'block':
      return sendNotchAction({ action: 'block', time: msg.time });
    case 'reload':
      location.reload();
      return true;
    case 'pomodoro':
      if (action === 'stop') return sendNotchAction({ action: 'pomodoro-stop' });
      if (action === 'resume') return sendNotchAction({ action: 'pomodoro-resume', id: msg.id, endTime: msg.endTime });
      return sendNotchAction({ action: 'pomodoro-start', seconds: msg.seconds, label: msg.label, host: currentHost() });
    case 'alerts':
      return action === 'open' ? sendNotchAction({ action: 'alert-open', id: msg.id }) : changeFeed(action, msg);
    case 'markSeen':
      return patchStorage(FEED_SEEN_KEY, () => Date.now());
    case 'media': {
      const tabId = snapshot.media?.tabId ?? null;
      if (action === 'show') return sendNotchAction({ action: 'media-focus', tabId });
      send({ type: 'CHROME_MEDIA_ACTION', action, tabId });
      return true;
    }
    case 'rain':
      return action === 'pause' ? pauseRain() : playRain();
    case 'copy':
      return copyText(msg.text);
    case 'hide':
      return hideOnSite();
    case 'unhide':
      return showOnSite();
    case 'hidden':
      return leave();
    case 'lookaway':
      return resolveBreak(action, msg);
    // A page has no `chrome.tabs`: the worker opens the tab.
    case 'openTab':
      return sendNotchAction({ action: 'open-tab' });
    case 'openSettings':
      return sendNotchAction({ action: 'open-settings' });
    default:
      return true;
  }
}

// -- Tick scheduler (P5) ------------------------------------------------------

function tickIntervalMs() {
  if (document.hidden) return 0;
  // A break counts down (or waits for you to stop typing), so it needs the second.
  if (snapshot.lookaway) return 1000;
  // Closed, the notch shows no clock, so it needs no timer.
  if (currentView !== 'open') return 0;
  const t = Date.now();
  const pomoLive = !!(snapshot.pomodoro && snapshot.pomodoro.endTime > t);
  const countdownLive = !!(snapshot.countdown && snapshot.countdown.targetMs > t);
  return pomoLive || countdownLive ? 1000 : 30000;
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

// The renderer (notchView, about 40 kB) loads only when the notch is actually
// shown, so a site where the notch is off or hidden parses just this small
// controller (perf audit F11). One shared promise, so concurrent mounts never
// race into two hosts.
let viewModulePromise = null;
let mounting = null;
let mountEpoch = 0;

const loadNotchView = () => {
  viewModulePromise ??= import('./notchView');
  return viewModulePromise;
};

function mount() {
  if (view || mounting) return mounting;
  const epoch = ++mountEpoch;
  mounting = loadNotchView()
    .then(({ createNotchView }) => {
      // unmount() ran while the module was loading: stay unmounted.
      if (epoch !== mountEpoch || view) return;
      mountView(createNotchView);
    })
    .catch((e) => contextInvalidated(e))
    .finally(() => {
      if (epoch === mountEpoch) mounting = null;
    });
  return mounting;
}

function mountView(createNotchView) {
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
  // Closed: page scripts must not be able to read the user's tasks, events or
  // media through `#um-notch.shadowRoot`, or click Snooze/Skip for them.
  shadow = hostEl.attachShadow({ mode: 'closed' });
  host = hostEl;
  document.documentElement.appendChild(hostEl);

  view = createNotchView({
    root: shadow,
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
  mountEpoch += 1;
  mounting = null;
  clearInterval(tickTimer);
  tickTimer = 0;
  stopRain();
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
        if (hiding) return;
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
      now = Date.now();
      if (view) {
        view.update({ snapshot, now });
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
  // The service worker re-injects this script into already-open tabs after an
  // update; a tab that already booted keeps its single host.
  if (document.getElementById('um-notch')) return;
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
  // A tab opened in the background builds nothing until it is looked at.
  if (document.hidden) {
    document.addEventListener('visibilitychange', scheduleBoot, { once: true });
    return;
  }
  if (window.requestIdleCallback) {
    window.requestIdleCallback(init, { timeout: 200 });
  } else {
    setTimeout(init, 0);
  }
}

if (window === window.top) scheduleBoot();
