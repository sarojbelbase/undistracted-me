/**
 * Undistracted Me: Background Service Worker
 *
 * Responsibilities:
 *   1. Event reminders: alarm fires every minute; checks localStorage-synced events
 *      and fires a notification 5 minutes before each upcoming event.
 *   2. Pomodoro: page sends a POMODORO_DONE message; SW fires a completion notification.
 */

import {
  WEATHER_API,
  AIR_QUALITY_API,
  coarse,
  NEPSE_CHART_API,
  INTL_CHART_API,
  RSS_FEED_PROXY_URL,
  GCAL_EVENTS_API,
} from './constants/urls.js';
import { buildNotification, ICON } from './constants/notifications.js';
import { STORAGE_KEYS } from './constants/storageKeys.js';
import { extractDomain, syncManualRulesFromMirror } from './utilities/siteBlocker.js';
import { sanitizeUrl, sanitizeUrlList } from './utilities/sanitize.js';
import { isRoutineScheduleDue, isAppTriggerMatch } from './profiles/routines.js';
import { recordRoutineLastRun } from './profiles/routineLastRun.js';
import { readRegistry } from './profiles/registry.js';
import { REGISTRY_KEY, REQUEST_KEY } from './profiles/keys.js';
import { DEFAULT_MODULES, EVENT_MS } from './constants/notch.js';
import { todayStr } from './utilities/date.js';
import { writeEntry, readEntry } from './data/dataHub.js';
import { sameValue } from './utilities/mirrorStorage.js';
import { fromGoogle } from './utilities/calendarEvent.js';
import { runWatcherChecks, checkWatchNow } from './utilities/watcher.js';
import {
  ALARM_TICK, ALARM_RSS, ALARM_STOCKS, ALARM_WATCHER, syncBackgroundAlarms, changesAlarms, nextMidnight,
} from './utilities/backgroundAlarms.js';
import { getMenus } from './widgets/pocket/contextMenu.js';
import { saveRaw } from './utilities/wallpaperCache.js';
import {
  setupContextMenu, handleContextMenuClick, POCKET_MENU_ID, POCKET_FOLDER_DEFAULT_ID, POCKET_FOLDER_PREFIX, WATCH_PAGE_ID, WATCH_SELECTION_ID,
  BLOCK_FOREVER_ID, BLOCK_TODAY_ID, BLOCK_HOUR_ID, BLOCK_HALF_HOUR_ID,
} from './utilities/contextMenu.js';
import { API_BASE_URL } from './constants/env.js';
import { handleSelectionDone, pickPart } from './widgets/watcher/contextMenu.js';
import { WATCHER_KEYS } from './widgets/watcher/constants.js';
import { changeLine } from './widgets/watcher/describe.js';
import { softDelete as pocketSoftDelete, whenHydrated, flush } from './widgets/pocket/pocketStore.js';
import { nextRenewalDate } from './widgets/subscriptions/renewalDate.js';
import { ensureMcpConnection } from './mcp/bridge.js';
import { detectBrowser } from './utilities/telemetry/browser.js';
import { isTelemetryAllowed } from './utilities/telemetry/consent.js';
import { isTelemetryEnvironment } from './utilities/telemetry/environment.js';
import { ensureInstallInfo } from './utilities/telemetry/installInfo.js';
import { buildUninstallUrl, buildWelcomeUrl, daysSince } from './utilities/telemetry/uninstallUrl.js';
import './mcp/handlers/index.js';
import { initDailyLimits, getBlockSource } from './utilities/dailyLimits.js';
import { parseWeather } from './widgets/weather/utils.jsx';
import { getDateParts } from './widgets/dateToday/utils.js';
import * as watchList from './widgets/watcher/watcherStore.js';
import {
  startFlowRecording,
  stopFlowRecording,
  setFlowRecordingPaused,
  handleFlowRecorderMessage,
  installFlowRecordingListeners,
  checkFlowRecordingTimeout,
} from './flows/recording.js';
import {
  startFlowRun,
  continueFlowRun,
  stopFlowRun,
  checkFlowRunTimeout,
  handleFlowTabRemoved,
} from './flows/runner.js';
import { isOnline, netFetch, subscribeOnline } from './utilities/online';
import { refreshMail, refreshParkedMail } from './mail/counts.js';

// ─── Alarm names ──────────────────────────────────────────────────────────────
// The periodic ones that only run while there is work: utilities/backgroundAlarms.js.
const ALARM_LOOKAWAY = "UM_LOOKAWAY"; // fires every N min for eye-break reminders
const ALARM_PREFETCH = "UM_PREFETCH"; // fires every 30 min for background data pre-fetch
const ALARM_POMODORO = "UM_POMODORO"; // fires once when a notch-started focus session ends
const ALARM_MIDNIGHT = "UM_MIDNIGHT"; // fires once at midnight to refresh the notch date
const UNBLOCK_ALARM_PREFIX = "UM_UNBLOCK_"; // + domain: fires when its timed block ends

// Freshness window for the on-open prefetch: matches the ALARM_PREFETCH cadence.
const PREFETCH_TTL_MS = 30 * 60_000;

// ─── Event reminder helpers ───────────────────────────────────────────────────

// ─── Module-level state ─────────────────────────────────────────────────────

let storageCache = "[]";
let chromeSessions = {};
let chromeSessionOrder = [];

// IDs of events we've already notified for. Hydrated from chrome.storage.local
// on startup (MV3 kills the SW after ~30s idle, so in-memory-only would let the
// same event re-fire on the next wake while still inside the 5-min window).
const notified = new Set();

const EVENTS_FIRED_KEY = 'events_fired';

/** Hydrate the in-memory `notified` set from storage (pruned to today). */
async function loadEventsFired() {
  try {
    const { events_fired } = await chrome.storage.local.get(EVENTS_FIRED_KEY);
    if (events_fired && typeof events_fired === 'object') {
      const today = todayStr();
      for (const [key, day] of Object.entries(events_fired)) {
        if (day === today) notified.add(key);
      }
    }
  } catch { /* storage unavailable: rely on in-memory only */ }
}

/** Persist the in-memory `notified` set (pruned to today). */
function persistEventsFired() {
  try {
    const today = todayStr();
    const map = {};
    for (const key of notified) map[key] = today;
    chrome.storage.local.set({ [EVENTS_FIRED_KEY]: map });
  } catch { /* storage unavailable */ }
}

// Stores lat/lon sent from the page for weather pre-fetching
let prefetchCoords = null; // { lat, lon } or null

// ─── Notification config (synced from page via chrome.storage.local) ─────────
const defaultNotifConfig = () => ({
  enabled: true,
  types: { events: true, countdown: true, pomodoro: true, lookaway: true, occasion: true, watcher: true, subscriptions: true },
});
let notifConfig = defaultNotifConfig();

/**
 * Restore media sessions from storage, validating that each tab still exists
 * AND its content script is reachable.  Zombie content scripts (extension
 * reloaded during dev, tab never refreshed) cannot receive messages from the
 * new SW, so chrome.tabs.sendMessage fails: we drop those sessions.
 */
async function _restoreMediaSessions(stored) {
  if (!stored.length) return;
  try {
    const existingTabs = await chrome.tabs.query({});
    const existingIds = new Set(existingTabs.map(t => t.id));
    // Keep only entries whose tabs still exist
    let valid = stored.filter(s => existingIds.has(s.tabId));

    // Ping each valid tab's content script: if it's unreachable
    // (zombie from a previous extension reload), drop the session.
    const pingResults = await Promise.allSettled(
      valid.map(s =>
        chrome.tabs.sendMessage(s.tabId, { type: 'MEDIA_PING' }).then(() => true)
      ),
    );
    valid = valid.filter((_, i) => pingResults[i].status === 'fulfilled');

    if (valid.length < stored.length) {
      chromeSessions = {};
      chromeSessionOrder = [];
      for (const s of valid) {
        chromeSessions[s.tabId] = s;
        chromeSessionOrder.push(s.tabId);
      }
      _persistMediaSessions();
    } else {
      for (const s of valid) {
        chromeSessions[s.tabId] = s;
        chromeSessionOrder.push(s.tabId);
      }
    }
  } catch {
    // tabs.query may fail early in SW startup: keep all stored entries
    for (const s of stored) {
      chromeSessions[s.tabId] = s;
      chromeSessionOrder.push(s.tabId);
    }
  }
}

async function loadNotifConfig() {
  try {
    const result = await chrome.storage.local.get(['notif_enabled', 'notif_types']);
    const next = defaultNotifConfig();
    if (result.notif_enabled !== undefined) next.enabled = result.notif_enabled !== false;
    if (result.notif_types) next.types = { ...next.types, ...result.notif_types };
    notifConfig = next;
  } catch { /* storage unavailable */ }
}

// Read on every worker start: Chrome stops an idle worker after about 30 seconds
// and the next one begins with the defaults above. Every path that raises a
// notification awaits this first.
let configReady = loadNotifConfig();

async function restoreStoredMediaSessions() {
  try {
    const { chrome_media_sessions } = await chrome.storage.local.get('chrome_media_sessions');
    await _restoreMediaSessions(chrome_media_sessions ?? []);
  } catch { /* storage unavailable */ }
}

/** Returns true if the given notification type is permitted by user config. */
function notifAllowed(type) {
  return notifConfig.enabled && notifConfig.types[type] !== false;
}

/**
 * Prepend a fired notification to the notch feed mirror (`um_notch_feed`),
 * newest first, capped at 5. Best-effort: a storage miss or quota error never
 * throws into the notification path. `type` is a `NOTIFICATION_TYPES` id, `target`
 * what a press on it opens (see `openNotificationTarget`).
 */
async function pushNotchFeed(type, title, message, target = null) {
  try {
    const { um_notch_feed } = await chrome.storage.local.get('um_notch_feed');
    const feed = Array.isArray(um_notch_feed) ? um_notch_feed : [];
    const id =
      (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID?.()) ||
      `${Date.now()}-${Math.random()}`;
    feed.unshift({ id, type, title, message, at: Date.now(), ...(target && { target }) });
    await chrome.storage.local.set({ um_notch_feed: feed.slice(0, 5) });
  } catch {
    // storage unavailable: the feed mirror is best-effort only
  }
}

function checkEventReminders() {
  let events = [];
  try {
    events = JSON.parse(storageCache);
  } catch {
    return;
  }

  const now = Date.now();
  const WINDOW_MS = 5 * 60 * 1000; // notify 5 min before
  let newlyFired = false;

  for (const ev of events) {
    if (!ev.startDate || !ev.startTime) continue;
    const startMs = new Date(`${ev.startDate}T${ev.startTime}`).getTime();
    const key = `${ev.id}_${ev.startDate}_${ev.startTime}`;
    if (notified.has(key)) continue;

    const diff = startMs - now;
    if (diff >= 0 && diff <= WINDOW_MS) {
      notified.add(key);
      newlyFired = true;
      if (!notifAllowed('events')) continue;
      const notif = buildNotification('events', { title: ev.title, diffMs: diff, endTime: ev.endTime });
      chrome.notifications.create(`event_${key}`, notif);
      pushNotchFeed('events', notif.title, notif.message).catch(() => {});
    }
  }

  if (newlyFired) persistEventsFired();
}

// ─── Storage sync via chrome.storage.local ────────────────────────────────────
// The page writes events to localStorage; the SW can't read localStorage directly.
// We sync via chrome.storage.local: the page mirrors widget_events there on change,
// and the SW reads chrome.storage.local.

async function syncEventsFromStorage() {
  try {
    const result = await chrome.storage.local.get("widget_events");
    storageCache = result.widget_events || "[]";
    await Promise.all([loadEventsFired(), configReady]);
    checkEventReminders();
  } catch {
    // storage unavailable
  }
}

// ─── Occasion reminders (birthdays & anniversaries) ──────────────────────────

async function checkOccasionReminders() {
  await configReady;
  if (!notifAllowed('occasion')) return;

  const today = new Date();
  const todayMonth = today.getMonth() + 1;
  const todayDay = today.getDate();
  const todayHour = today.getHours();
  const year = today.getFullYear();

  // Only fire at 9 AM or later: never at midnight or random wake-up times.
  if (todayHour < 9) return;

  let all = [];
  let firedSet; // NOSONAR: reassigned in try block, initial value never read
  try {
    const result = await chrome.storage.local.get(['contacts_birthdays_cache', 'occasions_manual', 'occasions_fired']);
    all = [
      ...(result.contacts_birthdays_cache ?? []),
      ...(result.occasions_manual ?? []),
    ];
    // occasions_fired: array of keys already notified (persists across SW restarts)
    firedSet = new Set(result.occasions_fired ?? []);
  } catch { return; }

  const newlyFired = [];

  for (const entry of all) {
    if (!entry.month || !entry.day || !entry.name) continue;
    if (Number(entry.month) !== todayMonth || Number(entry.day) !== todayDay) continue;

    const key = `occasion_${entry.name}_${entry.type}_${year}`;
    if (notified.has(key) || firedSet.has(key)) continue;
    notified.add(key);
    newlyFired.push(key);

    const notif = buildNotification('occasion', { name: entry.name, occType: entry.type || 'birthday' });
    chrome.notifications.create(`occ_${Date.now()}`, notif);
    pushNotchFeed('occasion', notif.title, notif.message).catch(() => {});
  }

  if (newlyFired.length > 0) {
    // Persist so re-opened SW doesn't re-fire the same day.
    // Prune stale keys from previous years to keep storage lean.
    const pruned = [...firedSet].filter(k => k.endsWith(`_${year}`));
    chrome.storage.local.set({ occasions_fired: [...pruned, ...newlyFired] });
  }
}

// ─── Subscription renewal reminders ──────────────────────────────────────────

async function checkSubscriptionReminders() {
  await configReady;
  if (!notifAllowed('subscriptions')) return;

  const today = new Date();
  const todayHour = today.getHours();

  // Only fire at 9 AM or later: never at midnight or random wake-up times.
  if (todayHour < 9) return;

  const todayYmd = todayStr();
  let items = [];
  let firedSet;
  try {
    const result = await chrome.storage.local.get([
      STORAGE_KEYS.SUBSCRIPTIONS_ITEMS,
      STORAGE_KEYS.SUBSCRIPTIONS_NOTIFIED,
    ]);
    items = result[STORAGE_KEYS.SUBSCRIPTIONS_ITEMS] ?? [];
    firedSet = new Set(result[STORAGE_KEYS.SUBSCRIPTIONS_NOTIFIED] ?? []);
  } catch { return; }

  const newlyFired = [];

  for (const sub of items) {
    if (!sub || sub.paused) continue;
    if (!sub.name || !sub.startDate || !sub.cycle) continue;

    const next = nextRenewalDate(sub.startDate, sub.cycle, todayYmd);
    if (next !== todayYmd) continue;

    const key = `${sub.id}_${todayYmd}`;
    if (notified.has(key) || firedSet.has(key)) continue;
    notified.add(key);
    newlyFired.push(key);

    const amountLabel = sub.amount != null
      ? new Intl.NumberFormat('en-US', { style: 'currency', currency: sub.currency || 'USD', currencyDisplay: 'narrowSymbol' }).format(sub.amount)
      : null;
    const notif = buildNotification('subscriptions', { name: sub.name, amount: amountLabel });
    chrome.notifications.create(`sub_${Date.now()}`, notif);
    pushNotchFeed('subscriptions', notif.title, notif.message).catch(() => {});
  }

  if (newlyFired.length > 0) {
    // Prune stale keys from earlier days to keep storage lean.
    const pruned = [...firedSet].filter(k => k.endsWith(`_${todayYmd}`));
    chrome.storage.local.set({ [STORAGE_KEYS.SUBSCRIPTIONS_NOTIFIED]: [...pruned, ...newlyFired] });
  }
}

// ─── Once a day ──────────────────────────────────────────────────────────────

// Birthdays and renewals change with the day, not with the minute: look once a
// day, and again when the lists or the notification switches change.
const REMINDERS_DAY_KEY = 'um_reminders_day';
const REMINDER_INPUTS = [
  'contacts_birthdays_cache', 'occasions_manual', STORAGE_KEYS.SUBSCRIPTIONS_ITEMS,
  'notif_enabled', 'notif_types',
];
let reminderChanges = 0;

async function checkDailyReminders() {
  if (new Date().getHours() < 9) return;
  const today = todayStr();
  const session = chrome.storage.session;
  if (session && (await session.get(REMINDERS_DAY_KEY))[REMINDERS_DAY_KEY] === today) return;
  const seen = reminderChanges;
  await checkOccasionReminders();
  await checkSubscriptionReminders();
  // A change that arrived while looking is looked at on the next tick.
  if (session && seen === reminderChanges) await session.set({ [REMINDERS_DAY_KEY]: today });
}

globalThis.addEventListener("install", () => {
  globalThis.skipWaiting();
});

globalThis.addEventListener("activate", (event) => {
  event.waitUntil(
    globalThis.clients.claim().then(() => restoreStoredMediaSessions()),
  );
  chrome.alarms.get(ALARM_PREFETCH, (a) => {
    if (!a && prefetchCoords)
      chrome.alarms.create(ALARM_PREFETCH, { periodInMinutes: 30 });
  });
});

// ── Install identity, welcome tab and uninstall survey URL ───────────────────
// Pure URL builders live in utilities/telemetry (no PostHog import here).
// Everything is best effort: a failure must never affect the rest of the SW.
async function refreshUninstallUrl() {
  try {
    const consent = await isTelemetryAllowed();
    const dev = !(await isTelemetryEnvironment());
    const info = await ensureInstallInfo();
    const got = await chrome.storage.local.get(STORAGE_KEYS.USAGE_SNAPSHOT);
    const snap = got[STORAGE_KEYS.USAGE_SNAPSHOT] || {};
    const url = buildUninstallUrl({
      iid: info.id,
      version: chrome.runtime.getManifest().version,
      browser: detectBrowser(),
      days: daysSince(info.date),
      opens: snap.opens,
      widgets: snap.widgets,
      tour: snap.tour,
      consent,
      dev,
    });
    await chrome.runtime.setUninstallURL(url);
  } catch { /* best effort */ }
}

// The welcome page decides whether it is worth showing: it already knows the
// visitor's source (UTM tag or referrer from their landing visit) it links the
// install and asks the SW to close the tab silently; otherwise it asks to be
// shown so it can ask "where did you find us?". Chromium only: Firefox has no
// externally_connectable, so there the tab opens in the foreground as before.
const WELCOME_TAB_KEY = 'um_welcome_tab';
const ALARM_WELCOME = 'UM_WELCOME_FALLBACK';
const WELCOME_ORIGIN = 'https://undistracted.me';

async function settleWelcomeTab(show, fromTabId = null) {
  try {
    const got = await chrome.storage.session.get(WELCOME_TAB_KEY);
    const tabId = got[WELCOME_TAB_KEY];
    if (typeof tabId !== 'number') return;
    if (fromTabId !== null && fromTabId !== tabId) return;
    await chrome.storage.session.remove(WELCOME_TAB_KEY);
    chrome.alarms.clear(ALARM_WELCOME);
    if (show) await chrome.tabs.update(tabId, { active: true });
    else await chrome.tabs.remove(tabId);
  } catch { /* tab already closed by the user */ }
}

async function handleFirstInstall() {
  try {
    const consent = await isTelemetryAllowed();
    const dev = !(await isTelemetryEnvironment());
    const info = await ensureInstallInfo({ fresh: true });
    const browser = detectBrowser();
    const quiet = browser !== 'firefox' && !!chrome.storage.session;
    const tab = await chrome.tabs.create({
      url: buildWelcomeUrl({
        iid: info.id,
        version: chrome.runtime.getManifest().version,
        browser,
        ext: quiet ? chrome.runtime.id : null,
        consent,
        dev,
      }),
      active: !quiet,
    });
    if (quiet && tab?.id !== undefined) {
      await chrome.storage.session.set({ [WELCOME_TAB_KEY]: tab.id });
      // No answer from the page (offline, blocked, slow): show it anyway.
      chrome.alarms.create(ALARM_WELCOME, { delayInMinutes: 0.5 });
    }
  } catch { /* best effort */ }
}

chrome.runtime.onMessageExternal?.addListener((msg, sender, sendResponse) => {
  const origin = sender?.origin || (sender?.url ? new URL(sender.url).origin : '');
  if (origin !== WELCOME_ORIGIN || msg?.type !== 'UM_WELCOME') return false;
  settleWelcomeTab(msg.known !== true, sender?.tab?.id ?? null);
  sendResponse({ ok: true });
  return false;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEYS.USAGE_SNAPSHOT]) refreshUninstallUrl();
});
// Backfill id/date for existing installs and keep the uninstall URL fresh.
refreshUninstallUrl();

chrome.runtime.onInstalled.addListener((details) => {
  if (details?.reason === 'install') handleFirstInstall().then(refreshUninstallUrl);
  else refreshUninstallUrl();
  if (details?.reason === 'update') removeOldProfileBlocking().catch(() => {});
  injectContentScripts();
  setupContextMenu();
  chrome.storage.local.set({ um_browser_start_time: Date.now() });
});

/** Older versions kept blocking rules per profile (ids 2000-2999). Nothing lifts them now. */
async function removeOldProfileBlocking() {
  const removeRuleIds = (await chrome.declarativeNetRequest.getDynamicRules())
    .filter((r) => r.id >= 2000 && r.id <= 2999)
    .map((r) => r.id);
  if (removeRuleIds.length) await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds });
  await chrome.storage.local.remove('um_profile_rules');
}

// Also inject on service worker startup: covers the case where Chrome restarts
// or the extension is reloaded while tabs are already open.
chrome.runtime.onStartup.addListener(() => {
  injectContentScripts();
  setupContextMenu();
  chrome.storage.local.set({ um_browser_start_time: Date.now() });
  // Re-establish the local MCP bridge if enabled (no-op when disabled/connected).
  ensureMcpConnection().catch(() => {});
});

// Start the daily-limit time tracker + rule reconciler (listeners + alarm).
initDailyLimits();

// Seed the notch ambient mirror (weather, top sites, date) once at startup, and
// book its refresh for the next midnight, when the date changes.
syncNotchAmbient().catch(() => {});
scheduleMidnightRefresh().catch(() => {});

/**
 * Routine dedup: routine id -> epoch ms the worker last ran it (the start of
 * the minute for a schedule, the visit for a site trigger). Kept in storage
 * because Chrome stops an idle worker after ~30s and the next one evaluates
 * again. It has its own key: `um_routine_last_run` is also written by the page,
 * whose notify actions never reach the screen, so skipping on it would lose
 * the notification.
 */
const routineFired = new Map();
const ROUTINE_FIRED_TTL_MS = 24 * 60 * 60 * 1000;

function loadRoutineFired() {
  return chrome.storage.local
    .get(STORAGE_KEYS.ROUTINE_SW_FIRED)
    .then((result) => {
      for (const [id, at] of Object.entries(result[STORAGE_KEYS.ROUTINE_SW_FIRED] ?? {})) {
        if (!routineFired.has(id)) routineFired.set(id, at);
      }
    })
    .catch(() => {});
}

let routineFiredReady = loadRoutineFired();

/** Remember that a routine just ran, here and for the next worker. */
function markRoutineFired(id, at) {
  routineFired.set(id, at);
  const recent = [...routineFired].filter(([, ts]) => Date.now() - ts < ROUTINE_FIRED_TTL_MS);
  chrome.storage.local.set({ [STORAGE_KEYS.ROUTINE_SW_FIRED]: Object.fromEntries(recent) });
  recordRoutineLastRun(id);
}

/** The routines of the profile in use that can run without a page. */
async function readRoutines() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.ROUTINES_SW);
  const routines = result[STORAGE_KEYS.ROUTINES_SW];
  return Array.isArray(routines) ? routines : [];
}

/** Run a routine's actions in order. A profile switch goes last: it swaps everything. */
async function runRoutineActions(routine) {
  const actions = (Array.isArray(routine.actions) ? routine.actions : [])
    .map((action, index) => ({ action, index }))
    .sort((a, b) => Number(a.action?.type === 'activateProfile') - Number(b.action?.type === 'activateProfile'));
  for (const { action, index } of actions) {
    if (action?.type === 'notify') {
      await fireRoutineNotify(routine, action, index);
    } else if (action?.type === 'activateProfile') {
      await fireRoutineActivateProfile(action);
    } else if (action?.type === 'openTab') {
      await fireRoutineOpenTab(action);
    } else if (action?.type === 'openTabGroup') {
      await fireRoutineOpenTabGroup(action);
    } else if (action?.type === 'runFlow') {
      await fireRoutineRunFlow(routine, action);
    }
  }
}

/**
 * Fire the schedule-triggered routines that are due, with the action types the
 * worker supports. Every other routine action stays page-only.
 *
 * @since 4.12.0
 */
async function runRoutineScheduleEvaluation() {
  try {
    const routines = await readRoutines();
    await routineFiredReady;
    const now = new Date();
    const minute = now.getTime() - now.getSeconds() * 1000 - now.getMilliseconds();

    for (const routine of routines) {
      if (!routine || routine.enabled === false) continue;
      if (!isRoutineScheduleDue(routine.trigger, now)) continue;
      if (routineFired.get(routine.id) === minute) continue;
      markRoutineFired(routine.id, minute);
      await runRoutineActions(routine);
    }
  } catch (err) {
    // A routine miss must never crash the tick.
    console.warn('[bg] routine schedule evaluation failed', err);
  }
}

/**
 * A site-triggered routine fires at most once per cooldown window, so
 * sub-navigation within a matching site (which fires `tabs.onUpdated`
 * repeatedly) does not re-fire it.
 */
const APP_TRIGGER_COOLDOWN_MS = 60_000;

/**
 * Fire any `app`-triggered routine matching the active tab's URL.
 * @param {string} tabUrl The active tab's current URL.
 */
async function evaluateAppTrigger(tabUrl) {
  if (typeof tabUrl !== 'string' || !tabUrl) return;
  if (!chrome.tabs) return;
  try {
    const routines = await readRoutines();
    await routineFiredReady;
    const now = Date.now();

    for (const routine of routines) {
      if (!routine || routine.enabled === false) continue;
      if (routine.trigger?.type !== 'app') continue;
      if (!isAppTriggerMatch(routine.trigger, tabUrl)) continue;
      if (now - (routineFired.get(routine.id) ?? 0) < APP_TRIGGER_COOLDOWN_MS) continue;
      markRoutineFired(routine.id, now);
      await runRoutineActions(routine);
    }
  } catch (err) {
    // An app-trigger miss must never crash the tab listeners.
    console.warn('[bg] app-trigger evaluation failed', err);
  }
}

/** Fire a routine's `runFlow` action: start the flow and return immediately. */
async function fireRoutineRunFlow(routine, action) {
  const flowId = typeof action?.params?.flowId === 'string' ? action.params.flowId : '';
  if (!flowId) return;
  await startFlowRun({ flowId, source: 'routine', routineId: routine?.id });
}

/** Fire a routine's `notify` action as an OS notification. */
async function fireRoutineNotify(routine, action, index) {
  const params = action?.params && typeof action.params === 'object' ? action.params : {};
  const title = typeof params.title === 'string' ? params.title : '';
  const body = typeof params.body === 'string' ? params.body : '';
  await showRoutineNotification(`routine-${routine.id}-${index}`, title, body);
}

/** A routine's notification, whether the worker or an open page ran it. */
async function showRoutineNotification(id, title, body) {
  // Skip an empty title+body, matching the page-side `dispatchNotify`.
  if (!title && !body) return;
  if (!chrome.notifications?.create) return;
  await configReady;
  // The master switch covers routine notifications too.
  if (!notifConfig.enabled) return;
  try {
    await chrome.notifications.create(id, { type: 'basic', iconUrl: ICON, title, message: body });
  } catch {
    /* notifications unavailable */
  }
}

/**
 * Ask for another profile. The worker cannot switch: an open page, or the next
 * new tab, picks the request up.
 */
async function fireRoutineActivateProfile(action) {
  const id = typeof action?.params?.profileId === 'string' ? action.params.profileId : '';
  if (!id) return;
  const registry = await readRegistry();
  if (registry.activeId === id || !registry.items.some((p) => p.id === id)) return;
  await chrome.storage.local.set({ [REQUEST_KEY]: { id, at: Date.now(), source: 'routine' } });
}

/** Fire a routine's `openTab` action: open one URL in a new tab. */
async function fireRoutineOpenTab(action) {
  const url = sanitizeUrl(action?.params?.url);
  if (!url) return;
  if (!chrome.tabs?.create) return;
  try {
    await chrome.tabs.create({ url });
  } catch {
    /* tabs API unavailable or rejected */
  }
}

/** Fire a routine's `openTabGroup` action: open one tab per URL and group them. */
async function fireRoutineOpenTabGroup(action) {
  const urls = sanitizeUrlList(action?.params?.urls);
  const title = typeof action?.params?.title === 'string' ? action.params.title.trim() : '';
  if (urls.length === 0) return;
  if (!chrome.tabs?.create) return;

  const tabIds = [];
  for (const url of urls) {
    try {
      const tab = await chrome.tabs.create({ url });
      if (tab && typeof tab.id === 'number') tabIds.push(tab.id);
    } catch {
      /* skip a failed tab; continue with the rest */
    }
  }

  // Group when the API exists (Chromium). On Firefox `chrome.tabs.group` does
  // not exist, so the tabs simply stay open ungrouped. Never throws.
  if (tabIds.length > 1 && chrome.tabs?.group && chrome.tabGroups?.update) {
    try {
      const groupId = await chrome.tabs.group({ tabIds });
      if (title && typeof groupId === 'number') {
        await chrome.tabGroups.update(groupId, { title });
      }
    } catch {
      /* grouping unavailable: tabs remain ungrouped */
    }
  }
}

/** What a click on a reminder opens: the watched page, else the new tab it belongs to. */
async function openNotificationTarget(notifId) {
  let url = chrome.runtime.getURL('entries/index.html');
  if (notifId.startsWith('watcher_')) {
    const { [WATCHER_KEYS.items]: items } = await chrome.storage.local.get(WATCHER_KEYS.items);
    url = sanitizeUrl(items?.find((w) => `watcher_${w.id}` === notifId)?.url) ?? url;
  }
  await chrome.tabs.create({ url });
}

chrome.notifications.onClicked.addListener((notifId) => {
  chrome.notifications.clear(notifId);
  openNotificationTarget(notifId).catch(() => {});
});

// Catch up on a scheduled routine due at this very minute.
runRoutineScheduleEvaluation().catch(() => {});

// ─── `app` trigger: fire routines when a matching site is opened/activated ───
// The SW cannot see page-only actions, so an `app` trigger only runs the
// SW-firable actions (`notify`, `activateProfile`, `openTab`, `openTabGroup`).
// Both listeners are guarded for `chrome.tabs` absence (web/dev mode) and wrap
// their work in try/catch so a bad tab URL never breaks tab event delivery.
if (chrome.tabs?.onUpdated) {
  chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
    try {
      if (!changeInfo.url && changeInfo.status !== 'complete') return;
      if (tab?.active !== true) return;
      evaluateAppTrigger(changeInfo.url || tab?.url || tab?.pendingUrl);
    } catch {
      /* never let a malformed tab object break the listener */
    }
  });
}

if (chrome.tabs?.onActivated) {
  chrome.tabs.onActivated.addListener(({ tabId }) => {
    if (!chrome.tabs?.get) return;
    chrome.tabs
      .get(tabId)
      .then((tab) => evaluateAppTrigger(tab?.url))
      .catch(() => {});
  });
}

/**
 * Programmatically injects every manifest content script into already-open tabs
 * that match its patterns. Necessary because manifest content_scripts are only
 * auto-injected into pages that load *after* the extension is installed or
 * updated. Without the notch entry, every open tab keeps no notch after an
 * upgrade, and `fireLookAway` would suppress the notification for a surface that
 * does not exist.
 *
 * Reads the paths from the manifest at runtime so it works correctly regardless
 * of build-time filename hashing.
 */
function injectContentScripts() {
  for (const cs of chrome.runtime.getManifest().content_scripts ?? []) {
    const files = cs?.js;
    const patterns = cs?.matches;
    if (!files?.length || !patterns?.length) continue;

    chrome.tabs.query({ url: patterns }, (tabs) => {
      for (const tab of tabs ?? []) {
        if (!tab.id) continue;
        chrome.scripting
          .executeScript({ target: { tabId: tab.id }, files })
          .catch(() => {
            /* tab may be discarded or restricted */
          });
      }
    });
  }
}

// ─── LookAway: sleep / idle detection ─────────────────────────────────────────
// `chrome.alarms` is a wall-clock timer: it keeps counting while the laptop is
// asleep or the browser is closed, then fires a "catch-up" alarm on wake with
// the ORIGINAL scheduledTime. Left alone, that means time the machine was off
// would count toward the next break. We reset the countdown whenever we detect
// the machine was not in active use, so a break only ever fires after a full
// interval of real, awake, in-browser time.

// Safely above normal alarm jitter: Chrome may delay alarms by up to ~1 min,
// but a gap this large means the browser/OS was genuinely not running.
const LOOKAWAY_LATE_RESET_MS = 2 * 60_000;

/** Restart the LookAway countdown from now: a full interval of active use. */
function resetLookAwayCountdown(periodInMinutes) {
  const period = Math.max(1, periodInMinutes ?? 1);
  chrome.alarms.clear(ALARM_LOOKAWAY, () => {
    chrome.alarms.create(ALARM_LOOKAWAY, { periodInMinutes: period });
  });
  chrome.storage.local.remove(["lookaway_due", "lookaway_shown_at"]);
}

/**
 * Can the notch show the break in the tab you are looking at? Only on a normal web
 * page, with the notch on and not hidden on that site. Anywhere else (a browser
 * page, a new tab, the notch turned off) a system notification is the fallback.
 */
function notchCanShowBreak(tab, store) {
  let host = "";
  try {
    const url = new URL(tab?.url || "");
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    host = url.hostname;
  } catch {
    return false;
  }
  // No mirror yet means the notch has never rendered on this profile; do not
  // suppress the notification for a surface that cannot exist.
  if (!store.notch_settings || store.notch_settings.enabled === false) return false;
  const hidden = Array.isArray(store.notch_hidden_hosts) ? store.notch_hidden_hosts : [];
  return !hidden.includes(host);
}

/**
 * Show the break as a system notification. Used whenever no focused surface can
 * take it: a browser-internal page, a hidden host, or Chrome not being the
 * focused window (the user is in another app).
 */
function notifyLookAway() {
  const notif = buildNotification('lookaway');
  chrome.notifications.create('lookaway_' + Date.now(), notif);
  pushNotchFeed('lookaway', notif.title, notif.message).catch(() => {});
}

/**
 * Signal the browser that a break is due. The tab you are looking at shows it: a
 * website through the notch, a new tab through the overlay. Either one clears the
 * flag when you finish, snooze or skip, which removes it from every other tab.
 * When Chrome is not the focused window the notification is the only surface
 * that can reach the user, so let it fire even if a notch tab exists.
 */
async function fireLookAway(now) {
  await configReady;
  chrome.storage.local.get(["lookaway_enabled", "lookaway_notify", "notch_settings", "notch_hidden_hosts"], (store) => {
    if (store.lookaway_enabled === false) return;
    chrome.storage.local.remove("lookaway_shown_at");
    chrome.storage.local.set({ lookaway_due: now });
    if (store.lookaway_notify === false) return; // user opted out
    if (!notifAllowed('lookaway')) return; // master/type toggle off
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      const isNewTab =
        activeTab?.url === "chrome://newtab/" ||
        activeTab?.pendingUrl === "chrome://newtab/" ||
        activeTab?.url?.startsWith("chrome-extension://") ||
        activeTab?.url?.startsWith("moz-extension://");
      // Only suppress the notification when the browser window is focused and
      // the page can actually show the break. A visible but unfocused tab in
      // another app must not claim it silently.
      const notifyIfNoSurface = (focused) => {
        if (focused && (isNewTab || notchCanShowBreak(activeTab, store))) return;
        notifyLookAway();
      };
      // Promise form, matching dailyLimits: a callback that never fires would
      // silently drop the notification.
      Promise.resolve(chrome.windows?.getLastFocused?.())
        .then((win) => notifyIfNoSurface(!!win?.focused))
        .catch(() => notifyIfNoSurface(false));
    });
  });
}

function handleLookAwayAlarm(alarm) {
  const now = Date.now();
  const lateMs = now - alarm.scheduledTime;

  // Fired late → the browser was closed or the OS was suspended. Reset the
  // countdown rather than ambush the user the moment they sit back down.
  if (lateMs > LOOKAWAY_LATE_RESET_MS) {
    resetLookAwayCountdown(alarm.periodInMinutes);
    return;
  }

  // Cross-check the OS idle/locked state (chrome.idle / browser.idle). If the
  // user is away or the screen is locked, don't nag: reset the countdown.
  const idleApi = globalThis.chrome?.idle ?? globalThis.browser?.idle;
  if (idleApi?.queryState) {
    // 60s detection window: a brief pause isn't mistaken for being away.
    idleApi.queryState(60, (state) => {
      if (state === 'idle' || state === 'locked') {
        resetLookAwayCountdown(alarm.periodInMinutes);
        return;
      }
      fireLookAway(now);
    });
    return;
  }

  fireLookAway(now);
}

// Fires a "watcher" notification for every watch that changed during a check
// run, gated by the user's notification settings.
async function notifyWatcherChanges(result) {
  if (!result?.changed?.length) return;
  await configReady;
  if (!notifAllowed('watcher')) return;
  for (const w of result.changed) {
    const notif = buildNotification('watcher', { title: w.title, message: changeLine(w) });
    chrome.notifications.create(`watcher_${w.id}`, notif);
    pushNotchFeed('watcher', notif.title, notif.message, `watcher_${w.id}`).catch(() => {});
  }
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_WELCOME) {
    settleWelcomeTab(true);
    return;
  }
  if (alarm.name === ALARM_TICK) runTickJobs();
  if (alarm.name === ALARM_MIDNIGHT) syncNotchAmbient().then(scheduleMidnightRefresh).catch(() => {});
  if (alarm.name === ALARM_POMODORO) completeNotchPomodoro().catch(() => {});
  if (alarm.name === ALARM_PREFETCH) {
    prefetch(runWeatherPrefetch);
    prefetch(runGcalPrefetch);
    prefetch(runMailPrefetch);
  }
  if (alarm.name === ALARM_RSS) prefetch(runRssPrefetch);
  if (alarm.name === ALARM_STOCKS) prefetch(runStocksPrefetch);
  if (alarm.name === ALARM_WATCHER) runWatcherChecks().then(notifyWatcherChanges).catch(() => {});

  // ── LookAway break alarm ─────────────────────────────────────────────────
  if (alarm.name === ALARM_LOOKAWAY) {
    handleLookAwayAlarm(alarm);
  }

  // ── Site blocker auto-unblock alarm ──────────────────────────────────────
  if (alarm.name.startsWith(UNBLOCK_ALARM_PREFIX)) {
    // Rebuild from the saved list: the site may have been blocked again since.
    syncBlocker();
  }
});

/** The once-a-minute work. Afterwards the tick stops if nothing is left to do. */
function runTickJobs() {
  return Promise.allSettled([
    syncEventsFromStorage().then(syncNotchEvents),
    checkDailyReminders(),
    runRoutineScheduleEvaluation(),
    checkFlowRecordingTimeout(),
    checkFlowRunTimeout(),
    // Reconnect the MCP bridge if it dropped (no-op when already connected).
    ensureMcpConnection(),
    // Safety net if the one-shot alarm was lost (browser restart, SW eviction).
    completeNotchPomodoro(),
  ]).then(syncBackgroundAlarms);
}

/** Match the periodic alarms to the saved work. A tick that starts also runs now. */
async function syncAlarms() {
  const started = await syncBackgroundAlarms();
  if (started.includes(ALARM_TICK)) runTickJobs();
}

// ─── Weather pre-fetch ───────────────────────────────────────────────────────

/**
 * Where the saved forecast is for: all a freshly started worker knows. Only
 * while the notch shows the weather, which it does with no tab open: a place is
 * not sent for a forecast that nothing is going to show.
 */
async function savedCoords() {
  const notch = (await chrome.storage.local.get('notch_settings').catch(() => null))?.notch_settings;
  const modules = notch?.modules ?? DEFAULT_MODULES;
  if (!notch || notch.enabled === false || !(modules.includes('weather') || modules.includes('rain'))) return null;
  const entry = await readEntry('weather').catch(() => null);
  return typeof entry?.lat === 'number' && typeof entry?.lon === 'number' ? entry : null;
}

async function runWeatherPrefetch() {
  const coords = prefetchCoords ?? (await savedCoords());
  if (!coords) return;
  const { lat, lon } = coords;
  try {
    // Use the same weather params as the widget's fetchOpenMeteo() (always metric
    // because the widget's per-instance unit preference isn't accessible in the SW).
    const weatherParams = new URLSearchParams({
      latitude: coarse(lat),
      longitude: coarse(lon),
      current: 'temperature_2m,apparent_temperature,weather_code,wind_gusts_10m,precipitation,is_day',
      hourly: 'precipitation_probability,weather_code,wind_gusts_10m',
      forecast_hours: 12,
      temperature_unit: 'celsius',
      wind_speed_unit: 'kmh',
      timezone: 'auto',
    });
    const aqiParams = new URLSearchParams({
      latitude: coarse(lat),
      longitude: coarse(lon),
      current: 'us_aqi,pm2_5',
      timezone: 'auto',
    });

    // Fetch weather + AQI in parallel; AQI failure is non-fatal
    const [weatherResult, aqiResult] = await Promise.allSettled([
      netFetch(`${WEATHER_API}?${weatherParams}`, {
        signal: AbortSignal.timeout(10000),
      }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`OM ${r.status}`)))),
      netFetch(`${AIR_QUALITY_API}?${aqiParams}`, {
        signal: AbortSignal.timeout(6000),
      }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`AQI ${r.status}`)))),
    ]);

    if (weatherResult.status !== 'fulfilled') return; // weather is mandatory
    const data = weatherResult.value;
    const aqiData = aqiResult.status === 'fulfilled' ? aqiResult.value : null;

    // Write to the shared DataHub: both canvas and Focus Mode read this.
    await writeEntry('weather', data, { aqiData, lat, lon });
  } catch {
    // Network unavailable: skip silently
  }
}

/** Loads skipped because there was no internet: they run once it is back. */
const missed = new Set();
const prefetch = (run) => {
  if (!isOnline()) return missed.add(run);
  return run().then(() => run === runWeatherPrefetch && syncNotchAmbient()).catch(() => {});
};
subscribeOnline(() => {
  if (!isOnline()) return;
  const runs = [...missed];
  missed.clear();
  runs.forEach(prefetch);
});

function handlePrefetchSync(msg) {
  // msg.lat, msg.lon: store in module state
  prefetchCoords = { lat: msg.lat, lon: msg.lon };
  // Create/update the prefetch alarm
  chrome.alarms.get(ALARM_PREFETCH, (existing) => {
    if (!existing) {
      chrome.alarms.create(ALARM_PREFETCH, { periodInMinutes: 30 });
    }
  });
  // Run an immediate prefetch only when the cached data is stale (or the coords
  // moved): the 30-min alarm covers periodic refresh, so opening N tabs must
  // not fire N redundant weather/AQI/GCAL round-trips on top of it.
  readEntry('weather')
    .then((weather) => {
      const coordsChanged = !weather || weather.lat !== msg.lat || weather.lon !== msg.lon;
      const stale = !weather || Date.now() - (weather.updatedAt || 0) > PREFETCH_TTL_MS;
      if (coordsChanged || stale) runWeatherPrefetch();
    })
    .catch(() => runWeatherPrefetch());

  chrome.storage.local.get('gcal_prefetched_at')
    .then(({ gcal_prefetched_at } = {}) => {
      if (!gcal_prefetched_at || Date.now() - gcal_prefetched_at > PREFETCH_TTL_MS) {
        runGcalPrefetch();
      }
    })
    .catch(() => runGcalPrefetch());
}

// ─── GCal pre-fetch ───────────────────────────────────────────────────────────

/**
 * Returns a valid Google OAuth access token for use in the service worker, or null.
 * Reads the unified PKCE token from chrome.storage.local (written by googleAuth.js).
 * The service worker never triggers an interactive flow: if no valid token is
 * stored, it returns null and lets the page handle auth on the next open.
 */
async function getGcalToken() {
  try {
    const result = await chrome.storage.local.get('google_tokens');
    const stored = result.google_tokens ?? null;
    if (!stored?.access_token) return null;
    // Only use if not expired (with 60 s buffer); let the page handle refresh
    if (stored.expires_at - Date.now() > 60_000) return stored.access_token;
  } catch { /* storage unavailable */ }
  return null;
}

/**
 * Fetches upcoming Google Calendar events and writes them to
 * chrome.storage.local['gcal_events_cache'] so the page gets instant data
 * on the next new-tab open (loadCachedGcalEvents reads from that key).
 */
async function runGcalPrefetch() {
  try {
    // The profile can change while this is fetching: what comes back belongs to
    // the account it started with.
    const { activeId } = await readRegistry();
    const { google_tokens: before } = await chrome.storage.local.get('google_tokens');
    const token = await getGcalToken();
    if (!token) return;

    const params = new URLSearchParams({
      maxResults: '32',
      orderBy: 'startTime',
      singleEvents: 'true',
      timeMin: new Date().toISOString(),
    });

    const res = await netFetch(
      `${GCAL_EVENTS_API}?${params}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10000),
      },
    );

    if (res.status === 401) {
      // Token rejected. Do NOT wipe google_tokens here: a 401 on an ostensibly
      // valid token can be clock skew or a transient server-side rejection, and
      // removing the refresh token would force a full interactive re-auth. Let
      // the page handle refresh/re-auth on the next open (googleAuth.js will
      // refresh via the stored refresh_token, or clear only on a genuine
      // revocation). Matches the Spotify "don't clear on transient failure"
      // convention.
      return;
    }
    if (!res.ok) return;

    const data = await res.json();
    const events = (data.items ?? []).filter((e) => e.eventType === 'default').map(fromGoogle);

    const { google_tokens: after } = await chrome.storage.local.get('google_tokens');
    // The tokens are swapped a moment before the registry names the new profile.
    if (after?.refresh_token !== before?.refresh_token) return;
    if ((await readRegistry()).activeId !== activeId) return;

    await chrome.storage.local.set({ gcal_events_cache: events, gcal_prefetched_at: Date.now() });
  } catch {
    // Network or auth error: skip silently
  }
}

// ─── Unread mail pre-fetch ───────────────────────────────────────────────────

/** The count of every profile that shows one (mail/counts.js). */
async function runMailPrefetch() {
  await refreshMail();
  await refreshParkedMail();
}

/** Weather may never have started the alarm: a stored count needs it too. */
function keepMailFresh(counts) {
  if (!Object.keys(counts ?? {}).length) return;
  chrome.alarms.get(ALARM_PREFETCH, (existing) => {
    if (!existing) chrome.alarms.create(ALARM_PREFETCH, { periodInMinutes: 30 });
  });
}

// ─── Stocks pre-fetch ─────────────────────────────────────────────────────────

/**
 * Fetches chart data for all configured stock symbols via the backend proxy
 * and writes results to the shared DataHub (`stocks` namespace, timestamped).
 */
async function runStocksPrefetch() {
  try {
    const stored = await chrome.storage.local.get('stocks_config');
    const symbols = stored.stocks_config ?? [];
    if (!symbols.length) return;

    const now = Math.floor(Date.now() / 1000);
    const start = now - 90 * 24 * 60 * 60;

    const results = await Promise.allSettled(
      symbols.map(async (sym) => {
        // International symbols (INTL:) go through the backend proxy,
        // which returns the same normalized shape as the NEPSE path below.
        if (sym.startsWith('INTL:')) {
          const ticker = sym.slice('INTL:'.length);
          const url = `${INTL_CHART_API}?symbol=${encodeURIComponent(ticker)}`;
          const res = await netFetch(url, { signal: AbortSignal.timeout(10000) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          if (!Array.isArray(data?.prices) || data.prices.length < 2) return { sym, data: null };
          return { sym, data };
        }

        const url = `${NEPSE_CHART_API}?symbol=${encodeURIComponent(sym)}&from=${start}&to=${now}`;
        const res = await netFetch(url, { signal: AbortSignal.timeout(10000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json?.s !== 'ok') return { sym, data: null };
        const c = json.c;
        const o = json.o;
        const h = json.h;
        const l = json.l;
        const v = json.v;
        if (!Array.isArray(c) || c.length < 2) return { sym, data: null };
        const n = c.length;
        return {
          sym,
          data: {
            prices: c,
            ltp: c[n - 1],
            prevClose: c[n - 2],
            open: o?.[n - 1],
            high: h?.[n - 1],
            low: l?.[n - 1],
            volume: v?.[n - 1],
          },
        };
      }),
    );

    if (results.every((r) => r.status === 'rejected')) return; // what is saved stays
    const saved = (await readEntry('stocks'))?.data;
    const savedPrice = (sym) => (Array.isArray(saved) ? saved.find((s) => s.sym === sym)?.data : null);
    const data = results.map((r, i) =>
      r.status === 'fulfilled' ? r.value : { sym: symbols[i], data: savedPrice(symbols[i]) || 'error' },
    );

    // Write to the shared DataHub: both canvas and Focus Mode read this.
    await writeEntry('stocks', data, { symbolsKey: JSON.stringify(symbols) });
  } catch {
    // Network unavailable: skip silently
  }
}

// ─── RSS queue pre-fetch ─────────────────────────────────────────────────

// RSS queue constants
const RSS_QUEUE_MAX = 20;

async function runRssPrefetch() {
  try {
    // Read the list of feed URLs configured by the user
    const stored = await chrome.storage.local.get('rss_feed_config');
    const config = stored.rss_feed_config ?? [];
    if (!config.length) return;

    // Fetch all feeds in parallel via the backend proxy
    const results = await Promise.allSettled(
      config.map(async ({ url, label }) => {
        const res = await netFetch(`${RSS_FEED_PROXY_URL}?url=${encodeURIComponent(url)}`, {
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        if (json.error) throw new Error(json.error);
        // Tag each item with the feed label
        return (json.items ?? []).map((item) => ({ ...item, source: item.source || label }));
      }),
    );

    if (results.every((r) => r.status === 'rejected')) return; // what is saved stays
    // Merge all successful items. A feed that did not answer keeps its saved ones.
    const feedsKey = config.map((c) => c.url).join('|');
    const loaded = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    const saved = loaded.length && results.some((r) => r.status === 'rejected') ? await readEntry('rss') : null;
    const links = new Set(loaded.map((it) => it.link));
    const allItems = saved?.feedsKey === feedsKey && Array.isArray(saved.data)
      ? [...loaded, ...saved.data.filter((it) => !links.has(it.link))]
      : loaded;

    // Sort by date descending, keep the 20 most recent
    const sorted = allItems
      .filter((it) => it.title)
      .sort((a, b) => {
        const da = a.isoDate ? new Date(a.isoDate).getTime() : 0;
        const db = b.isoDate ? new Date(b.isoDate).getTime() : 0;
        return db - da;
      })
      .slice(0, RSS_QUEUE_MAX);

    if (sorted.length) await writeEntry('rss', sorted, { feedsKey }); // nothing is no news
  } catch {
    // Network unavailable or malformed: skip silently
  }
}

// ─── Messages from the page ───────────────────────────────────────────────────

async function handlePomodoroDone(msg) {
  await configReady;
  if (!notifAllowed('pomodoro')) return;
  const notif = buildNotification('pomodoro', { preset: msg.preset });
  chrome.notifications.create('pomodoro_done', notif);
  pushNotchFeed('pomodoro', notif.title, notif.message).catch(() => {});
}

async function handleCountdownDone(msg) {
  await configReady;
  if (!notifAllowed('countdown')) return;
  const notif = buildNotification('countdown', { title: msg.title, body: msg.body });
  chrome.notifications.create(`countdown_done_${Date.now()}`, notif);
  pushNotchFeed('countdown', notif.title, notif.message).catch(() => {});
}

function handleEventsUpdated(msg) {
  storageCache = JSON.stringify(msg.events);
  chrome.storage.local.set({ widget_events: storageCache });
  syncNotchEvents().catch(() => {});
}

function handleLookawaySync(msg) {
  chrome.storage.local.set({
    lookaway_notify: msg.notify !== false,
    lookaway_enabled: msg.enabled,
  });
  if (msg.enabled) {
    chrome.alarms.get(ALARM_LOOKAWAY, (existing) => {
      if (
        !existing ||
        Math.round(existing.periodInMinutes) !== Number(msg.intervalMins)
      ) {
        chrome.alarms.clear(ALARM_LOOKAWAY, () => {
          chrome.alarms.create(ALARM_LOOKAWAY, {
            periodInMinutes: msg.intervalMins,
          });
        });
      }
    });
  } else {
    chrome.alarms.clear(ALARM_LOOKAWAY);
    chrome.storage.local.remove(["lookaway_due", "lookaway_shown_at"]);
  }
}

function handleMediaSessionUpdate(msg, sender) {
  const tabId = sender?.tab?.id ?? null;
  if (tabId === null) return;
  chromeSessions[tabId] = { ...msg.data, tabId, lastUpdated: Date.now() };
  chromeSessionOrder = [
    tabId,
    ...chromeSessionOrder.filter((id) => id !== tabId),
  ].slice(0, 3);
  for (const id of Object.keys(chromeSessions)) {
    if (!chromeSessionOrder.includes(Number(id))) delete chromeSessions[id];
  }
  // Persist to storage so the widget gets instant data on mount (no SW wakeup
  // needed) and sessions survive the MV3 service worker being killed.
  _persistMediaSessions();
}

function handleMediaSessionClear(sender) {
  const tabId = sender?.tab?.id ?? null;
  if (tabId !== null && chromeSessions[tabId]) {
    delete chromeSessions[tabId];
    chromeSessionOrder = chromeSessionOrder.filter((id) => id !== tabId);
    _persistMediaSessions();
  }
}

function _persistMediaSessions() {
  const sessions = chromeSessionOrder.map((id) => chromeSessions[id]).filter(Boolean);
  chrome.storage.local.set({ chrome_media_sessions: sessions });
}

function handleChromeMediaAction(msg) {
  const VALID_MEDIA_ACTIONS = new Set(["play", "pause", "next", "previous"]);
  if (!VALID_MEDIA_ACTIONS.has(msg.action)) return;
  const tabId = msg.tabId ?? chromeSessionOrder[0] ?? null;
  if (tabId != null && chromeSessions[tabId]) {
    chrome.tabs
      .sendMessage(tabId, { type: "MEDIA_ACTION", action: msg.action })
      .catch(() => { });
  }
}

// ─── Manual blocks ────────────────────────────────────────────────────────────

/**
 * One alarm per running timed block, at the moment it ends. Reads the mirrored
 * list (the worker has no localStorage) and drops alarms nothing needs any more.
 */
async function scheduleUnblockAlarms() {
  const { blocked_sites } = await chrome.storage.local.get('blocked_sites');
  const wanted = new Map();
  for (const site of blocked_sites ?? []) {
    if (!site?.domain || site.infinite || !(site.blockedUntil > Date.now())) continue;
    wanted.set(UNBLOCK_ALARM_PREFIX + site.domain, site.blockedUntil);
  }
  for (const { name } of await chrome.alarms.getAll()) {
    if (name.startsWith(UNBLOCK_ALARM_PREFIX) && !wanted.has(name)) await chrome.alarms.clear(name);
  }
  // Creating an alarm that already exists moves it.
  for (const [name, when] of wanted) chrome.alarms.create(name, { when });
}

/** Make the manual rules and their timers match the saved list, one run at a time. */
let blockerSync = Promise.resolve();
function syncBlocker() {
  blockerSync = blockerSync
    .then(() => Promise.all([syncManualRulesFromMirror(), scheduleUnblockAlarms()]))
    .catch((err) => console.warn('[blocker] sync failed:', err));
}

// Every start: an extension update drops the alarms, and a block can run out
// while the browser is closed.
syncBlocker();

/** Another profile is in use: forget what was read for the last one and read again. */
function onProfileSwitched() {
  storageCache = '[]';
  notified.clear();
  routineFired.clear();
  routineFiredReady = loadRoutineFired();
  configReady = loadNotifConfig();
  syncEventsFromStorage().then(syncNotchEvents).catch(() => {});
  syncNotchAmbient().catch(() => {});
  syncAlarms().catch(() => {});
}

// React to blocked_sites changes from the popup/newtab page (which write to
// chrome.storage.local in blockSite). This is how the SW learns about new blocks.
chrome.storage.onChanged.addListener((changes, area) => {
  if (changesAlarms(changes, area)) syncAlarms();
  if (area === 'local') {
    if (changes.blocked_sites) {
      syncBlocker();
    }
    if (changes[STORAGE_KEYS.MAIL_UNREAD]) keepMailFresh(changes[STORAGE_KEYS.MAIL_UNREAD].newValue);
    const registry = changes[REGISTRY_KEY];
    if (registry && registry.oldValue?.activeId !== registry.newValue?.activeId) onProfileSwitched();
    if (REMINDER_INPUTS.some((key) => changes[key])) {
      reminderChanges += 1;
      chrome.storage.session?.remove(REMINDERS_DAY_KEY);
    }
    // The notification switches, written by the settings store.
    if (changes.notif_enabled) notifConfig.enabled = changes.notif_enabled.newValue !== false;
    if (changes.notif_types) notifConfig.types = { ...notifConfig.types, ...changes.notif_types.newValue };
    if (changes[STORAGE_KEYS.MCP]) {
      // Toggle-on connects, toggle-off disconnects. ensureMcpConnection reads
      // the fresh config itself, so this is safe on every MCP config change.
      ensureMcpConnection().catch(() => {});
    }
  }
});

/**
 * Validates that each session's tab still exists and its content script is
 * reachable (not a zombie from a previous extension reload).  Cleans up
 * invalid entries from memory and storage, then sends the valid list.
 * Falls back to reading from storage when the input list is empty.
 */
async function _validateAndSendSessions(candidates, sendResponse) {
  // If we have live candidates, validate them.  Otherwise read from storage.
  let sessions = candidates;
  if (!sessions.length) {
    const result = await chrome.storage.local.get('chrome_media_sessions');
    sessions = result.chrome_media_sessions ?? [];
  }

  if (!sessions.length) { sendResponse([]); return; }

  let valid = sessions;
  try {
    const existingTabs = await chrome.tabs.query({});
    const existingIds = new Set(existingTabs.map(t => t.id));
    valid = sessions.filter(s => existingIds.has(s.tabId));

    // Ping each valid tab's content script: unreachable = zombie, drop it.
    if (valid.length) {
      const pings = await Promise.allSettled(
        valid.map(s =>
          chrome.tabs.sendMessage(s.tabId, { type: 'MEDIA_PING' }).then(() => true)
        ),
      );
      valid = valid.filter((_, i) => pings[i].status === 'fulfilled');
    }

    if (valid.length < sessions.length) {
      // Rebuild in-memory state from only the still-valid sessions
      chromeSessions = {};
      chromeSessionOrder = [];
      for (const s of valid) {
        chromeSessions[s.tabId] = s;
        chromeSessionOrder.push(s.tabId);
      }
      _persistMediaSessions();
    }
  } catch { /* tabs.query failed: return as-is */ }

  sendResponse(valid);
}

// Undo a context-menu save: the toast's Undo un-saves (soft-deletes) the just
// added item. Await hydration and flush so the write survives an SW suspend.
async function handlePocketUndo(id) {
  await whenHydrated();
  pocketSoftDelete(id);
  await flush();
}

/**
 * Resolve which candidate top-site hosts are blocked (the block list or a hit
 * daily limit), so the notch mirror leaves them out.
 */
async function getNotchBlockedHosts(sites) {
  const candidates = new Set();
  for (const s of sites) {
    if (!s || typeof s.url !== 'string') continue;
    if (!/^https?:\/\//i.test(s.url)) continue;
    const host = extractDomain(s.url);
    if (host) candidates.add(host);
  }

  const blockedHosts = new Set();
  for (const host of candidates) {
    const src = await getBlockSource(host);
    if (src.source) blockedHosts.add(host);
  }
  return blockedHosts;
}

const newTabUrl = (open) => chrome.runtime.getURL(`entries/index.html${open ? `?open=${open}` : ''}`);

/**
 * What you did in the notch on a website. Answers `true`, `false` or
 * `{ ok, reason, ...facts }`: the notch says it where you pressed, so nothing here
 * shows a notice of its own.
 */
async function handleNotchAction(msg, sender) {
  const tab = sender?.tab;
  switch (msg?.action) {
    case 'pomodoro-start': return startNotchPomodoro(msg);
    case 'pomodoro-stop': return stopNotchPomodoro();
    case 'pomodoro-resume': return resumeNotchPomodoro(msg);
    case 'open-tab': await chrome.tabs.create({ url: newTabUrl() }); return true;
    case 'open-settings': await chrome.tabs.create({ url: newTabUrl('notch') }); return true;
    case 'alert-open': return openNotchAlert(msg.id);
    case 'media-focus': return focusMediaTab(msg.tabId);
    case 'save': return saveFromNotch(msg, tab);
    case 'save-undo': return undoNotchSave(msg.id);
    case 'watch': return watchFromNotch(msg, tab);
    case 'watch-stop': return stopNotchWatch(msg.id);
    case 'block': return blockFromNotch(msg, tab);
    default: return false;
  }
}

/** "This page" (default) or the text you had selected, into a folder or the default one. */
async function saveFromNotch(msg, tab) {
  if (!tab?.url) return false;
  const selection = msg.target === 'selection' && typeof msg.selectionText === 'string' ? msg.selectionText : '';
  if (msg.target === 'selection' && selection.trim() === '') return false;
  const folderId = typeof msg.folderId === 'string' && msg.folderId ? msg.folderId : null;
  const res = await handleContextMenuClick({
    menuItemId: folderId ? `${POCKET_FOLDER_PREFIX}${folderId}` : POCKET_FOLDER_DEFAULT_ID,
    pageUrl: tab.url,
    quiet: true,
    ...(selection ? { selectionText: selection } : {}),
  }, tab);
  if (!res || res.status === 'empty') return false;
  return { ok: true, status: res.status, id: res.status === 'added' ? res.item?.id ?? null : null };
}

async function undoNotchSave(id) {
  if (typeof id !== 'string') return false;
  await handlePocketUndo(id);
  return true;
}

/**
 * "Anything new" starts at once. A price, a word or one part needs an answer from
 * you: the add dialog in a new tab, or the picker on the page.
 */
async function watchFromNotch(msg, tab) {
  if (!/^https?:/i.test(tab?.url || '')) return false;
  if (msg.target !== 'page') {
    await handleContextMenuClick({ menuItemId: msg.target === 'element' ? WATCH_SELECTION_ID : WATCH_PAGE_ID, pageUrl: tab.url }, tab);
    return true;
  }
  await watchList.whenHydrated();
  const { id } = watchList.addWatch({ url: tab.url.split('#')[0], title: tab.title || '', kind: 'page' });
  await watchList.flush();
  // The first look is what later ones are compared with.
  checkWatchNow(id).catch(() => {});
  return { ok: true, id };
}

async function stopNotchWatch(id) {
  await watchList.whenHydrated();
  if (!watchList.getSnapshot().items.some((w) => w.id === id)) return false;
  watchList.removeWatch(id);
  await watchList.flush();
  return true;
}

const NOTCH_BLOCKS = { 30: BLOCK_HALF_HOUR_ID, 60: BLOCK_HOUR_ID, today: BLOCK_TODAY_ID, always: BLOCK_FOREVER_ID };

/** `until` is when the block ends by itself (null: never), as saved: a longer one stays. */
async function blockFromNotch(msg, tab) {
  const menuItemId = Object.hasOwn(NOTCH_BLOCKS, msg.time) && NOTCH_BLOCKS[msg.time];
  const domain = extractDomain(tab?.url);
  if (!menuItemId || !domain) return { ok: false, reason: 'cannot' };
  // Without a tab id the block shows no notice on the page.
  await handleContextMenuClick({ menuItemId, pageUrl: tab.url }, { url: tab.url });
  const { blocked_sites: list } = await readNotchStorage('blocked_sites');
  const site = Array.isArray(list) && list.find((s) => s?.domain === domain);
  return site ? { ok: true, until: site.infinite ? null : site.blockedUntil } : false;
}

async function openNotchAlert(id) {
  const { um_notch_feed: feed } = await readNotchStorage('um_notch_feed');
  const alert = Array.isArray(feed) && feed.find((f) => f?.id === id);
  await openNotificationTarget(String((alert && alert.target) || ''));
  return true;
}

/** Bring the tab that plays to the front. Only a tab that told us it plays. */
async function focusMediaTab(tabId) {
  const { chrome_media_sessions: sessions } = await readNotchStorage('chrome_media_sessions');
  if (!Array.isArray(sessions) || !sessions.some((s) => s?.tabId === tabId)) return false;
  const tab = await chrome.tabs.update(tabId, { active: true });
  if (tab?.windowId != null) await chrome.windows?.update?.(tab.windowId, { focused: true });
  return true;
}

// ─── Notch focus timer ────────────────────────────────────────────────────────
// A session started from a website lives in the `um_notch_pomodoro` mirror with
// owner 'sw' and a one-shot alarm. The first new tab to open adopts it (owner
// becomes 'app') and the alarm then does nothing. If no tab ever does, the alarm
// completes it here: notification plus a history record queued in
// `um_pomo_inbox`, which the app drains into its session history.

const NOTCH_POMO_KEY = 'um_notch_pomodoro';
const POMO_INBOX_KEY = 'um_pomo_inbox';
const MAX_NOTCH_POMO_SECS = 4 * 60 * 60;

function cleanHost(raw) {
  const host = String(raw || '').toLowerCase().replace(/^www\./, '');
  return /^[a-z0-9.-]{1,100}$/.test(host) ? host : '';
}

async function appendPomoInbox(record) {
  const stored = await readNotchStorage(POMO_INBOX_KEY);
  const inbox = Array.isArray(stored[POMO_INBOX_KEY]) ? stored[POMO_INBOX_KEY] : [];
  inbox.push(record);
  await chrome.storage.local.set({ [POMO_INBOX_KEY]: inbox.slice(-50) });
}

async function startNotchPomodoro(msg) {
  const secs = Math.round(Number(msg?.seconds));
  if (!Number.isFinite(secs) || secs < 1 || secs > MAX_NOTCH_POMO_SECS) return false;
  const stored = await readNotchStorage(NOTCH_POMO_KEY);
  const live = stored[NOTCH_POMO_KEY];
  if (live?.running && live.endTime > Date.now()) return { ok: false, reason: 'running' };
  const endTime = Date.now() + secs * 1000;
  const label = String(msg?.label || '').slice(0, 24) || `${Math.round(secs / 60)} min`;
  await chrome.storage.local.set({
    [NOTCH_POMO_KEY]: {
      running: true,
      endTime,
      duration: secs,
      sessionType: 'focus',
      preset: label,
      source: 'website',
      owner: 'sw',
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,
      host: cleanHost(msg?.host),
    },
  });
  chrome.alarms.create(ALARM_POMODORO, { when: endTime });
  return true;
}

async function stopNotchPomodoro() {
  const stored = await readNotchStorage(NOTCH_POMO_KEY);
  const p = stored[NOTCH_POMO_KEY];
  // Only a session the service worker still owns can be ended from a page.
  if (!p?.running || p.owner !== 'sw') return false;
  chrome.alarms.clear(ALARM_POMODORO);
  const left = Math.max(0, Math.round((p.endTime - Date.now()) / 1000));
  await appendPomoInbox({
    id: p.id,
    preset: p.preset,
    duration: p.duration,
    elapsed: Math.max(0, p.duration - left),
    completedAt: Date.now(),
    type: 'focus',
    note: '',
    completed: false,
    startedFrom: 'website',
    completedFrom: 'website',
    host: p.host || '',
  });
  await chrome.storage.local.set({ [NOTCH_POMO_KEY]: null });
  return true;
}

/** Undo "End session": the record that ending it left in the inbox becomes the session again. */
async function resumeNotchPomodoro(msg) {
  const stored = await readNotchStorage([NOTCH_POMO_KEY, POMO_INBOX_KEY]);
  const inbox = Array.isArray(stored[POMO_INBOX_KEY]) ? stored[POMO_INBOX_KEY] : [];
  const record = inbox.find((r) => r.id === msg?.id && !r.completed);
  const endTime = Number(msg?.endTime);
  const left = endTime - Date.now();
  if (!record || stored[NOTCH_POMO_KEY]?.running || !(left > 0 && left <= record.duration * 1000)) return false;
  await chrome.storage.local.set({
    [POMO_INBOX_KEY]: inbox.filter((r) => r !== record),
    [NOTCH_POMO_KEY]: {
      running: true, endTime, duration: record.duration, sessionType: 'focus', preset: record.preset,
      source: 'website', owner: 'sw', id: record.id, host: record.host,
    },
  });
  chrome.alarms.create(ALARM_POMODORO, { when: endTime });
  return true;
}

async function completeNotchPomodoro() {
  const stored = await readNotchStorage(NOTCH_POMO_KEY);
  const p = stored[NOTCH_POMO_KEY];
  if (!p?.running || p.owner !== 'sw') return;
  if (p.endTime - Date.now() > 1500) return; // not due yet
  chrome.alarms.clear(ALARM_POMODORO);
  // A session that ended long ago (browser was closed) is dropped, not logged as a fresh finish.
  if (Date.now() - p.endTime < 10 * 60 * 1000) {
    await appendPomoInbox({
      id: p.id,
      preset: p.preset,
      duration: p.duration,
      completedAt: p.endTime,
      type: 'focus',
      note: '',
      completed: true,
      startedFrom: 'website',
      completedFrom: 'website',
      host: p.host || '',
    });
    handlePomodoroDone({ preset: p.preset });
  }
  await chrome.storage.local.set({ [NOTCH_POMO_KEY]: null });
}

/** The ambient rain URL for the notch. Resolved here because a page's CSP can block a content-script fetch. */
async function getNotchRainUrl() {
  try {
    const res = await netFetch(`${API_BASE_URL}/audio/rain`);
    if (!res.ok) return '';
    const { url } = await res.json();
    return typeof url === 'string' && /^https:\/\//.test(url) ? url : '';
  } catch {
    return '';
  }
}

// ─── Notch hub consolidated state ─────────────────────────────────────────────

/** Read chrome.storage.local, tolerating missing keys and non-extension runs. */
async function readNotchStorage(keys) {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.local?.get) return {};
    return await chrome.storage.local.get(keys);
  } catch {
    return {};
  }
}

/** The saved OpenMeteo forecast (the DataHub `weather` entry) as the notch shows it. */
async function readNotchWeather() {
  try {
    const entry = await readEntry('weather');
    if (entry?.data?.current) {
      const weather = parseWeather(entry.data);
      return weather.temperature == null ? null : weather; // the notch shows the degrees
    }
  } catch { /* storage unavailable */ }
  return null;
}

/**
 * Mirror the next 3 events (upcoming or in progress) to `um_notch_events` as
 * `{ id, title, startMs, endMs, allDay, link, join }`. `endMs` is null when an event
 * has no end time: a timed one then counts for `EVENT_MS`, one without a time for its
 * day. `link` opens it, and `join` says the link is a call.
 * Written from the current `storageCache` on events update and the 1-min tick.
 */
async function syncNotchEvents() {
  try {
    let events = [];
    try { events = JSON.parse(storageCache || '[]'); } catch { events = []; }
    if (!Array.isArray(events)) return;

    const now = Date.now();
    const list = events
      .filter((ev) => ev && ev.startDate)
      .map((ev) => {
        const startMs = new Date(`${ev.startDate}T${ev.startTime || '00:00'}`).getTime();
        const lastDay = ev.endDate || ev.startDate;
        let rawEndMs = ev.endTime ? new Date(`${lastDay}T${ev.endTime}`).getTime() : null;
        // Several whole days. Google's last day is the one after it.
        if (!ev.startTime && lastDay > ev.startDate) rawEndMs = new Date(`${lastDay}T00:00`).setHours(ev._source === 'gcal' ? 0 : 24);
        return {
          id: ev.id,
          title: ev.title,
          startMs,
          endMs: Number.isFinite(rawEndMs) ? rawEndMs : null,
          allDay: !ev.startTime,
          link: sanitizeUrl(ev.meetLink) ?? sanitizeUrl(ev.htmlLink) ?? null,
          join: !!sanitizeUrl(ev.meetLink),
        };
      })
      .filter((ev) => Number.isFinite(ev.startMs)
        && now < (ev.endMs ?? (ev.allDay ? new Date(ev.startMs).setHours(24) : ev.startMs + EVENT_MS)))
      .sort((a, b) => a.startMs - b.startMs)
      .slice(0, 3);

    await chrome.storage.local.set({ um_notch_events: list });
  } catch {
    // storage unavailable: the events mirror is best-effort only
  }
}

/** Compact EN + Nepali date strings for today (Asia/Kathmandu). */
function formatNotchDate() {
  try {
    const en = getDateParts('en');
    const ne = getDateParts('ne');
    return {
      en: `${en.weekday.slice(0, 3)}, ${en.month.slice(0, 3)} ${Number(en.day)}`,
      ne: `${ne.month} ${Number(ne.day)}, ${ne.year}`,
    };
  } catch {
    return { en: '', ne: '' };
  }
}

/** Resolve the notch hub's top sites (deduped, current/blocked dropped, max 6). */
async function collectNotchTopSites(sender, max = 6) {
  let sites = [];
  try {
    const raw = await chrome.topSites.get();
    sites = Array.isArray(raw) ? raw : [];
  } catch { /* topSites unavailable */ }
  if (!sites.length) return [];

  const blockedHosts = await getNotchBlockedHosts(sites);
  const currentHost = extractDomain(sender?.tab?.url || '');

  const seen = new Set();
  const out = [];
  for (const site of sites) {
    if (!site || typeof site.url !== 'string') continue;
    if (!/^https?:\/\//i.test(site.url)) continue;
    const host = extractDomain(site.url);
    if (!host || host === currentHost || seen.has(host) || blockedHosts.has(host)) continue;
    seen.add(host);
    out.push({ url: site.url, title: site.title });
    if (out.length === max) break;
  }
  return out;
}

/**
 * Refresh the notch ambient mirror (`um_notch_ambient`): weather, the short
 * top-sites list (with `host` resolved, blocked hosts already stripped) and
 * today's date. The current host is NOT filtered here: the content script
 * removes its own host per plan 9.2, so this stays tab-independent. Best-effort
 * and guarded so a top-sites or weather miss never throws.
 */
async function syncNotchAmbient() {
  try {
    const [weather, topSites] = await Promise.all([
      readNotchWeather(),
      collectNotchTopSites(null, 8).then((sites) =>
        sites.map((s) => ({ url: s.url, host: extractDomain(s.url), title: s.title })),
      ),
    ]);
    const ambient = { weather, topSites, date: formatNotchDate() };
    // Every write wakes the notch on every open site: skip one that changes nothing.
    const { um_notch_ambient: saved } = await chrome.storage.local.get('um_notch_ambient');
    if (saved && sameValue({ ...saved, at: undefined }, ambient)) return;
    await chrome.storage.local.set({ um_notch_ambient: { at: Date.now(), ...ambient } });
  } catch {
    // storage unavailable: the ambient mirror is best-effort only
  }
}

/**
 * Every new tab repeats its feed and symbol lists. Fetch only when a list changed
 * or nothing newer than one alarm period is cached for it.
 */
async function syncFeedList(key, list, namespace, isFor, maxAgeMin, run) {
  const stored = await chrome.storage.local.get(key);
  const changed = !sameValue(stored[key], list);
  if (changed) await chrome.storage.local.set({ [key]: list });
  const entry = await readEntry(namespace);
  const current = entry && isFor(entry) && Date.now() - (entry.updatedAt ?? 0) < maxAgeMin * 60_000;
  if (changed || !current) await run();
}

/** Book the notch date refresh for the next midnight (here or in Nepal). */
async function scheduleMidnightRefresh() {
  const when = nextMidnight() + 1000;
  const booked = await chrome.alarms.get(ALARM_MIDNIGHT);
  if (booked?.scheduledTime !== when) chrome.alarms.create(ALARM_MIDNIGHT, { when });
}

/**
 * A tab closed while its background photo was downloading (see
 * utilities/wallpaperFile.js). Only our own pages may ask: content scripts share
 * the id but not the address.
 */
function handleWallpaperSave(msg, sender) {
  if (sender?.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
  // An extension call now and then keeps the worker up through a slow download.
  const awake = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20_000);
  saveRaw(String(msg.url))
    .catch(() => {}) // the next tab downloads it itself
    .finally(() => clearInterval(awake));
}

// Message handler dispatch table
const MESSAGE_HANDLERS = {
  // A new tab found the counts of the other profiles old.
  MAIL_REFRESH_PARKED: () => {
    prefetch(refreshParkedMail);
  },
  'wallpaper-save': handleWallpaperSave,
  POMODORO_DONE: (msg) => { handlePomodoroDone(msg); },
  COUNTDOWN_DONE: (msg) => { handleCountdownDone(msg); },
  // Sent by `notifyUser`: notifications from routines the page runs itself.
  NOTIFY: (msg) => { showRoutineNotification(`routine-page-${Date.now()}`, String(msg.title ?? ''), String(msg.body ?? '')); },
  EVENTS_UPDATED: (msg) => { if (msg.events) handleEventsUpdated(msg); },
  LOOKAWAY_SYNC: (msg) => handleLookawaySync(msg),
  MEDIA_SESSION_UPDATE: (msg, sender) => handleMediaSessionUpdate(msg, sender),
  MEDIA_SESSION_CLEAR: (_msg, sender) => handleMediaSessionClear(sender),
  GET_CHROME_MEDIA: (_msg, _sender, sendResponse) => {
    const live = chromeSessionOrder.map((id) => chromeSessions[id]).filter(Boolean);
    // Validate live sessions: restored storage entries may reference tabs
    // whose content scripts are unreachable (zombie from extension reload).
    _validateAndSendSessions(live, sendResponse);
    return true;
  },
  CHROME_MEDIA_ACTION: (msg) => handleChromeMediaAction(msg),
  PREFETCH_SYNC: (msg) => { if (msg.lat && msg.lon) handlePrefetchSync(msg); },
  RSS_CONFIG_SYNC: (msg) => {
    if (!Array.isArray(msg.feeds)) return;
    const feedsKey = msg.feeds.map((f) => f.url).join('|');
    syncFeedList('rss_feed_config', msg.feeds, 'rss', (e) => e.feedsKey === feedsKey, 30, runRssPrefetch).catch(() => {});
  },
  STOCKS_CONFIG_SYNC: (msg) => {
    if (!Array.isArray(msg.symbols)) return;
    const symbolsKey = JSON.stringify(msg.symbols);
    syncFeedList('stocks_config', msg.symbols, 'stocks', (e) => e.symbolsKey === symbolsKey, 15, runStocksPrefetch).catch(() => {});
  },
  WATCHER_CHECK_NOW: (msg) => { if (msg.id) { checkWatchNow(msg.id).then(notifyWatcherChanges).catch(() => {}); } },
  WATCHER_CHANGED: (msg) => { notifyWatcherChanges(msg).catch(() => {}); }, // checked by a tab
  WATCHER_PICK: (msg) => { pickPart(msg).catch(() => {}); },
  WATCHER_SELECTION_DONE: (msg, sender) => { if (msg.payload) handleSelectionDone(msg.payload, sender?.tab).catch(() => {}); },
  POCKET_UNDO: (msg) => { if (msg.id) handlePocketUndo(msg.id); },
  NOTCH_RAIN_URL: (_msg, _sender, sendResponse) => {
    getNotchRainUrl().then((url) => sendResponse({ url })).catch(() => sendResponse({ url: '' }));
    return true;
  },
  NOTCH_ACTION: (msg, sender, sendResponse) => {
    handleNotchAction(msg, sender)
      .then((res) => sendResponse(typeof res === 'object' ? res : { ok: res === true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  },
  um_flow_rec_start: (msg, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) return false;
    startFlowRecording(msg, sender)
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ ok: false }));
    return true;
  },
  um_flow_rec_step: (msg, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) return false;
    handleFlowRecorderMessage(msg, sender)
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ ok: false }));
    return true;
  },
  um_flow_rec_hello: (msg, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) return false;
    handleFlowRecorderMessage(msg, sender)
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ ok: false }));
    return true;
  },
  um_rec_pause: (msg, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) return false;
    setFlowRecordingPaused(msg.paused)
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ ok: false }));
    return true;
  },
  um_rec_stop: (msg, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) return false;
    stopFlowRecording({ discard: msg.save !== true })
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ ok: false }));
    return true;
  },
  um_rec_review: (msg, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) return false;
    handleFlowRecorderMessage(msg, sender)
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ ok: false }));
    return true;
  },
  um_flow_run: (msg, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) return false;
    startFlowRun(msg)
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ ok: false }));
    return true;
  },
  um_flow_continue: (_msg, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) return false;
    sendResponse(continueFlowRun());
    return true;
  },
  um_flow_stop: (_msg, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) return false;
    stopFlowRun()
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ ok: false }));
    return true;
  },
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handler = MESSAGE_HANDLERS[msg.type];
  if (handler) return handler(msg, sender, sendResponse);
});

// Flow recorder lifecycle: navigation re-injection, tab close, new-tab notice.
installFlowRecordingListeners();

// Unified "Undistracted Me" context menu: route the click to the owner.
getMenus()?.onClicked?.addListener((info, tab) => {
  handleContextMenuClick(info, tab);
});

// Clear stored Chrome media state when the source tab is closed.
// Must persist to storage: otherwise stale sessions survive SW restarts
// and get restored, causing phantom media cards after tabs are gone.
chrome.tabs.onRemoved.addListener((tabId) => {
  handleFlowTabRemoved(tabId).catch(() => {});
  if (chromeSessions[tabId]) {
    delete chromeSessions[tabId];
    chromeSessionOrder = chromeSessionOrder.filter((id) => id !== tabId);
    _persistMediaSessions();
  }
});

// Every start: keep only the periodic alarms that have work (clears the ones an
// older version left running).
syncAlarms();
