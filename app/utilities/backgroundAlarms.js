/**
 * The periodic alarms of the service worker. An alarm wakes the worker, so each
 * one exists only while there is work for it. Runs in the worker only.
 */
import { STORAGE_KEYS } from '../constants/storageKeys';
import { WATCHER_KEYS } from '../widgets/watcher/constants';

export const ALARM_TICK = 'UM_TICK';       // reminders, schedules, routines and timeouts
export const ALARM_RSS = 'UM_RSS';         // RSS queue pre-fetch
export const ALARM_STOCKS = 'UM_STOCKS';   // stock chart pre-fetch
export const ALARM_WATCHER = 'UM_WATCHER'; // checks watched pages

const PERIOD_MIN = { [ALARM_TICK]: 1, [ALARM_RSS]: 30, [ALARM_STOCKS]: 15, [ALARM_WATCHER]: 1 };

const EVENTS_KEY = 'widget_events';
const LOCAL_WORK_KEYS = [
  EVENTS_KEY,
  'contacts_birthdays_cache',
  'occasions_manual',
  'rss_feed_config',
  'stocks_config',
  WATCHER_KEYS.items,
  STORAGE_KEYS.SUBSCRIPTIONS_ITEMS,
  STORAGE_KEYS.PROFILE_SCHEDULES,
  STORAGE_KEYS.PROFILE_SCHEDULE_ACTIVATED,
  STORAGE_KEYS.MCP,
  STORAGE_KEYS.NOTCH_POMODORO,
];
const SESSION_WORK_KEYS = [STORAGE_KEYS.FLOW_REC, STORAGE_KEYS.FLOW_RUN];

const list = (value) => (Array.isArray(value) ? value : []);

/** An event still ahead (a reminder to send) or still running (the notch drops it when it ends). */
function hasPendingEvent(raw, now) {
  let events;
  try {
    events = JSON.parse(raw ?? '[]');
  } catch {
    return false;
  }
  return list(events).some((ev) => {
    if (!ev?.startDate) return false;
    if (ev.startTime && Date.parse(`${ev.startDate}T${ev.startTime}`) >= now) return true;
    return Boolean(ev.endTime) && Date.parse(`${ev.endDate || ev.startDate}T${ev.endTime}`) > now;
  });
}

const hasScheduledWork = (profile) =>
  profile?.schedule?.enabled === true ||
  list(profile?.routines).some((r) => r && r.enabled !== false && r.trigger?.type === 'schedule');

/** Whether the one-minute tick has anything to do. */
export function needsTick(local, session, now = Date.now()) {
  const timer = local[STORAGE_KEYS.NOTCH_POMODORO];
  return (
    hasPendingEvent(local[EVENTS_KEY], now) ||
    list(local.contacts_birthdays_cache).length > 0 ||
    list(local.occasions_manual).length > 0 ||
    list(local[STORAGE_KEYS.SUBSCRIPTIONS_ITEMS]).some((s) => s && !s.paused) ||
    list(local[STORAGE_KEYS.PROFILE_SCHEDULES]).some(hasScheduledWork) ||
    Boolean(local[STORAGE_KEYS.PROFILE_SCHEDULE_ACTIVATED]) || // its closing prompt
    local[STORAGE_KEYS.MCP]?.enabled === true || // reconnects the bridge
    Boolean(timer?.running && timer.owner === 'sw') ||
    Boolean(session[STORAGE_KEYS.FLOW_REC] || session[STORAGE_KEYS.FLOW_RUN])
  );
}

/** Whether a storage change can start or end periodic work. */
export function changesAlarms(changes, area) {
  const keys = { local: LOCAL_WORK_KEYS, session: SESSION_WORK_KEYS }[area] ?? [];
  return keys.some((key) => key in changes);
}

async function apply() {
  const [local, session] = await Promise.all([
    chrome.storage.local.get(LOCAL_WORK_KEYS),
    chrome.storage.session.get(SESSION_WORK_KEYS),
  ]);
  const needed = {
    [ALARM_TICK]: needsTick(local, session),
    [ALARM_RSS]: list(local.rss_feed_config).length > 0,
    [ALARM_STOCKS]: list(local.stocks_config).length > 0,
    [ALARM_WATCHER]: list(local[WATCHER_KEYS.items]).some((w) => w?.enabled),
  };
  const started = [];
  for (const [name, wanted] of Object.entries(needed)) {
    const existing = await chrome.alarms.get(name);
    if (wanted && !existing) {
      chrome.alarms.create(name, { periodInMinutes: PERIOD_MIN[name] });
      started.push(name);
    } else if (!wanted && existing) {
      await chrome.alarms.clear(name);
    }
  }
  return started;
}

let queue = Promise.resolve();

/**
 * Bring the periodic alarms in line with the saved work, one run at a time.
 * Resolves with the names of the ones it started.
 */
export function syncBackgroundAlarms() {
  queue = queue.then(apply).catch((err) => {
    console.warn('[alarms] sync failed:', err);
    return [];
  });
  return queue;
}

const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60_000;

/** The next midnight here or in Nepal (UTC+5:45), whichever comes first. */
export function nextMidnight(now = Date.now()) {
  const here = new Date(now);
  const local = new Date(here.getFullYear(), here.getMonth(), here.getDate() + 1).getTime();
  const there = new Date(now + NEPAL_OFFSET_MS);
  const nepal = Date.UTC(there.getUTCFullYear(), there.getUTCMonth(), there.getUTCDate() + 1) - NEPAL_OFFSET_MS;
  return Math.min(local, nepal);
}
