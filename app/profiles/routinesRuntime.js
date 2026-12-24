/**
 * Routines runtime: executes a routine's actions and fires the routines of the
 * profile in use. A switch reloads every page, so the list never changes owner
 * under a running page.
 *
 * This is the single place that knows how to turn a routine's `actions` into
 * real device state. It reads and writes the Zustand stores directly (never the
 * React tree), so it can run from page start, from a manual "Run" or from the
 * in-page schedule ticker.
 *
 * Trigger coverage:
 *   - `manual`   : the Run button calls `runManualRoutine`.
 *   - `profile`  : the first page after a switch runs them (`ARRIVED_KEY`). They
 *                  never switch profile, or two profiles could bounce forever.
 *   - `schedule` : an in-page minute ticker fires `schedule` routines while the
 *                  new-tab page is open. In the extension the worker runs the
 *                  actions it can (`SW_ROUTINE_ACTION_TYPES`), the page the rest.
 *   - `location` : a `useLocationStore` subscription fires `location` routines
 *                  once per reverse-geocoded city change.
 *   - `battery`  : best-effort via `navigator.getBattery`, reacting to its
 *                  level/charging events and polled on the same 20s ticker.
 *   - `app`      : the service worker's alone (`app/bg.js`).
 *
 * @since 4.12.0
 */

import { useProfilesStore } from './useProfilesStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useLocationStore } from '../store/useLocationStore';
import { useRoutinesStore, mirrorRoutines } from './useRoutinesStore';
import { ARRIVED_KEY } from './keys';
import { notifyUser } from '../utilities/chrome';
import { sanitizeUrl, sanitizeUrlList } from '../utilities/sanitize.js';
import {
  isRoutineScheduleDue,
  isRoutineLocationDue,
  isRoutineBatteryDue,
  ROUTINE_FOCUS_KEYS,
  SW_ROUTINE_ACTION_TYPES,
} from './routines';
import { recordRoutineLastRun } from './routineLastRun';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { isOfflineError, netFetch } from '../utilities/online';

/** Track the last minute (epoch ms) a scheduled routine fired, to fire once. */
const _lastFired = new Map();

/** Normalize a city string for trigger comparison (trim + lowercase). */
function _normCity(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/** Last normalized city a location routine fired for, to fire once per change. */
let _lastLocationCity = null;

/** The resolved BatteryManager, or null when the API is unavailable. */
let _batteryManager = null;

/** Whether each battery routine was due at this tab's last look. */
const _batteryDue = new Map();

// ─── One tab runs it ──────────────────────────────────────────────────────────
// Every open tab sees the same city and battery changes. What reaches
// outside the tab is run by one of them, what only changes the page by each.

const OUTSIDE_ACTION_TYPES = ['openTab', 'openTabGroup', 'runFlow', 'notify'];
const CLAIM_WINDOW_MS = 60_000;
/** A battery stays low for hours. After this a claim nobody released expires. */
const BATTERY_CLAIM_MS = 12 * 60 * 60 * 1000;

function readClaims() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.ROUTINE_PAGE_FIRED)) ?? {};
  } catch {
    return {};
  }
}

/** Change the claims while no other tab does. */
function withClaims(change) {
  const run = () => {
    const claims = readClaims();
    const result = change(claims, Date.now());
    try {
      localStorage.setItem(STORAGE_KEYS.ROUTINE_PAGE_FIRED, JSON.stringify(claims));
    } catch { /* full storage: run rather than skip */ }
    return result;
  };
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request('um-routine-claims', run) : Promise.resolve().then(run);
}

/** True for the first tab to ask within `windowMs`. */
const claim = (key, windowMs) =>
  withClaims((claims, now) => {
    if (now - (claims[key] ?? 0) < windowMs) return false;
    for (const [other, at] of Object.entries(claims)) {
      if (now - at >= BATTERY_CLAIM_MS) delete claims[other];
    }
    claims[key] = now;
    return true;
  });

const release = (key) => withClaims((claims) => { delete claims[key]; });

const inPageOnly = (routine) => ({
  ...routine,
  actions: routine.actions.filter((a) => !OUTSIDE_ACTION_TYPES.includes(a.type)),
});

/** Run a routine this tab triggered by itself. */
function runTriggered(routine) {
  recordRoutineLastRun(routine.id);
  if (!routine.actions.some((a) => OUTSIDE_ACTION_TYPES.includes(a.type))) return runRoutineActions(routine);
  return claim(routine.id, CLAIM_WINDOW_MS)
    .then((mine) => runRoutineActions(mine ? routine : inPageOnly(routine)));
}

// ─── Action dispatchers ───────────────────────────────────────────────────────

async function dispatchActivateProfile(params) {
  const type = 'activateProfile';
  const profileId = typeof params.profileId === 'string' ? params.profileId : '';
  if (!profileId) return { type, ok: false, detail: 'No profile selected' };
  const { profiles, activeId, switchTo } = useProfilesStore.getState();
  if (!profiles.some((p) => p.id === profileId)) return { type, ok: false, detail: 'Unknown profile' };
  if (profileId === activeId) return { type, ok: true, detail: profileId };
  const switched = await switchTo(profileId, { source: 'routine' });
  return { type, ok: switched, detail: switched ? profileId : 'Could not switch profile' };
}

function dispatchSetTheme(params) {
  const settings = useSettingsStore.getState();
  const changed = [];
  if (typeof params.accent === 'string' && params.accent) {
    settings.setAccent(params.accent);
    changed.push('accent');
  }
  if (typeof params.mode === 'string' && params.mode) {
    settings.setMode(params.mode);
    changed.push('mode');
  }
  if (typeof params.cardStyle === 'string' && params.cardStyle) {
    settings.setCardStyle(params.cardStyle);
    changed.push('card style');
  }
  return {
    type: 'setTheme',
    ok: true,
    detail: changed.length ? `Changed ${changed.join(', ')}` : 'No change',
  };
}

function dispatchNotify(params) {
  const title = typeof params.title === 'string' ? params.title : '';
  const body = typeof params.body === 'string' ? params.body : '';
  if (!title && !body) return { type: 'notify', ok: false, detail: 'Empty notification' };
  notifyUser(title, body);
  return { type: 'notify', ok: true, detail: title || body };
}

/**
 * Start a flow from a routine. A routine you run yourself (the Run
 * button) is a manual run: you are here to watch it. Any other trigger is
 * unattended, so the flow must have Run on its own turned on.
 */
function dispatchRunFlow(params, { manual = false } = {}) {
  const flowId = typeof params.flowId === 'string' ? params.flowId : '';
  if (!flowId) return { type: 'runFlow', ok: false, detail: 'No flow selected' };
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) { // eslint-disable-line no-undef
    return { type: 'runFlow', ok: false, detail: 'Flows unavailable' };
  }
  try {
    chrome.runtime.sendMessage( // eslint-disable-line no-undef
      { type: 'um_flow_run', flowId, source: manual ? 'manual' : 'routine' },
      () => void chrome.runtime.lastError, // eslint-disable-line no-undef
    );
  } catch {
    return { type: 'runFlow', ok: false, detail: 'Flows unavailable' };
  }
  return { type: 'runFlow', ok: true, detail: 'Started' };
}

function dispatchOpenTab(params) {
  const url = sanitizeUrl(params.url);
  if (!url) return { type: 'openTab', ok: false, detail: 'Unsafe URL' };
  if (typeof chrome === 'undefined' || !chrome.tabs?.create) { // eslint-disable-line no-undef
    return { type: 'openTab', ok: false, detail: 'Tabs unavailable' };
  }
  // Promise.resolve keeps this safe when `create` is callback-style (returns
  // undefined): the rejection is swallowed instead of thrown.
  Promise.resolve(chrome.tabs.create({ url })).catch(() => {}); // eslint-disable-line no-undef
  return { type: 'openTab', ok: true, detail: url };
}

async function dispatchOpenTabGroup(params) {
  const urls = sanitizeUrlList(params.urls);
  const title = typeof params.title === 'string' ? params.title.trim() : '';
  if (urls.length === 0) return { type: 'openTabGroup', ok: false, detail: 'No URLs' };
  if (typeof chrome === 'undefined' || !chrome.tabs?.create) { // eslint-disable-line no-undef
    return { type: 'openTabGroup', ok: false, detail: 'Tabs unavailable' };
  }
  // Open one tab per URL, then group when the API exists (Chromium). On Firefox
  // `chrome.tabs.group` is absent, so the tabs stay open ungrouped. Never
  // throws. Awaited, so a profile switch after it cannot cut it short.
  await (async () => {
    const tabIds = [];
    for (const url of urls) {
      try {
        const tab = await chrome.tabs.create({ url }); // eslint-disable-line no-undef
        if (tab && typeof tab.id === 'number') tabIds.push(tab.id);
      } catch {
        /* skip a failed tab; continue with the rest */
      }
    }
    if (tabIds.length > 1 && chrome.tabs?.group && chrome.tabGroups?.update) { // eslint-disable-line no-undef
      try {
        const groupId = await chrome.tabs.group({ tabIds }); // eslint-disable-line no-undef
        if (title && typeof groupId === 'number') {
          await chrome.tabGroups.update(groupId, { title }); // eslint-disable-line no-undef
        }
      } catch {
        /* grouping unavailable: tabs remain ungrouped */
      }
    }
  })().catch(() => {});
  return { type: 'openTabGroup', ok: true, detail: `${urls.length} tabs` };
}

function dispatchToggleFocusSetting(params) {
  const key = typeof params.key === 'string' ? params.key : '';
  const value = params.value === true;
  const settings = useSettingsStore.getState();
  if (key === 'searchBar') settings.setFocusSearchBar(value);
  else if (key === 'tasks') settings.setFocusTasks(value);
  else if (ROUTINE_FOCUS_KEYS.includes(key)) settings.setFocusPanelEnabled(key, value);
  else return { type: 'toggleFocusSetting', ok: false, detail: 'Unknown setting' };
  return { type: 'toggleFocusSetting', ok: true, detail: `${key} ${value ? 'on' : 'off'}` };
}

/** A failure is a short code in `detail`: the result dialog shows it in words. */
async function dispatchFetchJson(params) {
  const url = sanitizeUrl(params.url);
  if (!url) return { type: 'fetchJson', ok: false, detail: 'unsafe' };
  try {
    const res = await netFetch(url, undefined, { anySite: true });
    if (!res.ok) return { type: 'fetchJson', ok: false, url, detail: 'status', status: res.status };
    const data = await res.json();
    return { type: 'fetchJson', ok: true, url, data };
  } catch (err) {
    // An answer that is not data fails in res.json(), anything else in fetch().
    let detail = err instanceof SyntaxError ? 'unreadable' : 'unreachable';
    if (isOfflineError(err)) detail = 'offline';
    return { type: 'fetchJson', ok: false, url, detail };
  }
}

/** Dispatch a single action to its handler. Returns a result descriptor. */
async function dispatchAction(action, opts = {}) {
  const params = action?.params && typeof action.params === 'object' ? action.params : {};
  switch (action?.type) {
    case 'activateProfile':
      return dispatchActivateProfile(params);
    case 'setTheme':
      return dispatchSetTheme(params);
    case 'notify':
      return dispatchNotify(params);
    case 'toggleFocusSetting':
      return dispatchToggleFocusSetting(params);
    case 'fetchJson':
      return dispatchFetchJson(params);
    case 'embedUrl': {
      const url = sanitizeUrl(params.url);
      if (!url) return { type: 'embedUrl', ok: false, detail: 'Unsafe URL' };
      return { type: 'embedUrl', ok: true, url };
    }
    case 'openTab':
      return dispatchOpenTab(params);
    case 'openTabGroup':
      return dispatchOpenTabGroup(params);
    case 'runFlow':
      return dispatchRunFlow(params, opts);
    default:
      return { type: action?.type ?? 'unknown', ok: false, detail: 'Unknown action' };
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Run every action in a routine, returning a result descriptor per action
 * (`{ type, ok, detail?, url?, data? }`). A profile switch reloads the page, so
 * `activateProfile` runs last whatever its position.
 *
 * @param {Object} routine A normalized routine.
 * @param {{manual?:boolean}} [opts] `manual` when the user pressed Run.
 * @returns {Promise<Object[]>} One result per action, in the order they ran.
 */
export async function runRoutineActions(routine, opts = {}) {
  const actions = Array.isArray(routine?.actions) ? routine.actions : [];
  const switches = (a) => a?.type === 'activateProfile';
  const results = [];
  for (const action of [...actions.filter((a) => !switches(a)), ...actions.filter(switches)]) {
    results.push(await dispatchAction(action, opts));
  }
  return results;
}

/**
 * Run a routine manually (the Run button). Alias of `runRoutineActions`
 * kept explicit so callers state their intent.
 *
 * @param {Object} routine A normalized routine.
 * @returns {Promise<Object[]>} One result per action.
 */
export function runManualRoutine(routine) {
  recordRoutineLastRun(routine?.id);
  return runRoutineActions(routine, { manual: true });
}

/**
 * Run the enabled `profile` routines of the profile in use. They never switch
 * profile: two profiles that switch to each other would reload forever.
 */
async function runProfileRoutines() {
  for (const routine of useRoutinesStore.getState().routines) {
    if (!routine.enabled || routine.trigger.type !== 'profile') continue;
    recordRoutineLastRun(routine.id);
    const actions = routine.actions.filter((a) => a.type !== 'activateProfile');
    await runRoutineActions({ ...routine, actions }).catch(() => {});
  }
}

/** True for the one tab that takes the mark a switch to this profile left. */
const takeArrival = () =>
  withClaims(() => {
    const { activeId } = useProfilesStore.getState();
    if (localStorage.getItem(ARRIVED_KEY) !== activeId) return false;
    localStorage.removeItem(ARRIVED_KEY);
    return true;
  });

/** Fire every enabled `schedule` routine that is due this minute, once. */
function fireScheduledRoutines(now) {
  // In the extension the worker runs these actions, open tabs or not.
  const inExtension = Boolean(globalThis.chrome?.runtime?.id);
  for (const routine of useRoutinesStore.getState().routines) {
    if (!routine.enabled || routine.trigger.type !== 'schedule') continue;
    if (!isRoutineScheduleDue(routine.trigger, now)) continue;
    const minute = now.getTime() - now.getSeconds() * 1000 - now.getMilliseconds();
    if (_lastFired.get(routine.id) === minute) continue;
    _lastFired.set(routine.id, minute);
    // The switch is made here too, after what this page runs.
    const actions = inExtension
      ? routine.actions.filter((a) => a.type === 'activateProfile' || !SW_ROUTINE_ACTION_TYPES.includes(a.type))
      : routine.actions;
    if (actions.length) runTriggered({ ...routine, actions }).catch(() => {});
  }
}

/** Fire every enabled `location` routine whose stored city matches `city`. */
function fireLocationRoutines(city) {
  for (const routine of useRoutinesStore.getState().routines) {
    if (!routine.enabled || routine.trigger.type !== 'location') continue;
    if (!isRoutineLocationDue(routine.trigger, city)) continue;
    runTriggered(routine).catch(() => {});
  }
}

/**
 * Fire every enabled `battery` routine that is newly due. Best-effort: no-ops
 * when the BatteryManager is unavailable or its state cannot be read. A routine
 * fires once when its level first crosses (at or below) the threshold and is
 * re-armed when the level recovers above it. A tab opened while the battery is
 * already low finds the routine claimed and leaves it alone.
 */
function fireBatteryRoutines() {
  const battery = _batteryManager;
  if (!battery) return;
  let level;
  let charging;
  try {
    level = battery.level * 100; // BatteryManager.level is 0..1
    charging = battery.charging;
  } catch {
    return;
  }
  for (const routine of useRoutinesStore.getState().routines) {
    if (!routine.enabled || routine.trigger.type !== 'battery') continue;
    const due = isRoutineBatteryDue(routine.trigger, level, charging);
    const before = _batteryDue.get(routine.id);
    if (due === before) continue;
    _batteryDue.set(routine.id, due);
    if (due) fireBattery(routine, before === undefined).catch(() => {});
    else release(`battery:${routine.id}`).catch(() => {});
  }
}

/** @param {boolean} firstLook this tab had not seen the battery yet */
async function fireBattery(routine, firstLook) {
  const mine = await claim(`battery:${routine.id}`, BATTERY_CLAIM_MS);
  if (!mine && firstLook) return;
  recordRoutineLastRun(routine.id);
  await runRoutineActions(mine ? routine : inPageOnly(routine));
}

let _batteryAsked = false;

/** Ask for the battery only once a routine needs it. */
function watchBattery() {
  if (_batteryAsked || typeof navigator === 'undefined' || typeof navigator.getBattery !== 'function') return;
  const wanted = useRoutinesStore.getState().routines.some((r) => r.enabled && r.trigger?.type === 'battery');
  if (!wanted) return;
  _batteryAsked = true;
  navigator
    .getBattery()
    .then((battery) => {
      _batteryManager = battery;
      const onChange = () => fireBatteryRoutines();
      try {
        battery.addEventListener('levelchange', onChange);
        battery.addEventListener('chargingchange', onChange);
      } catch {
        /* older engines without addEventListener */
      }
      fireBatteryRoutines();
    })
    .catch(() => {});
}

let _initialized = false;

/**
 * Register the runtime's listeners once. Called from the app entry
 * (`App.jsx`), never at module load, so unit tests that import the runtime for
 * its helpers do not start a ticker.
 *
 * @since 4.12.0
 */
export function initRoutinesRuntime() {
  if (_initialized) return;
  _initialized = true;

  mirrorRoutines();

  // `profile` trigger: this page may be the first one after a switch.
  if (localStorage.getItem(ARRIVED_KEY) === useProfilesStore.getState().activeId) {
    takeArrival().then((mine) => mine && runProfileRoutines()).catch(() => {});
  }

  // `location` trigger: fire once when the reverse-geocoded city changes to one
  // a routine tracks. The store updates on every refresh (status flips to
  // `loading`/`ready` without the city string changing), so guard on the
  // normalized city string, seeded from the already-resolved city.
  _lastLocationCity = _normCity(useLocationStore.getState().city);
  useLocationStore.subscribe((state) => {
    const city = _normCity(state.city);
    if (!city || city === _lastLocationCity) return;
    _lastLocationCity = city;
    fireLocationRoutines(city);
  });

  // `schedule` and `battery` triggers: tick every 20s and fire anything newly
  // due (schedule on the minute, battery when it first crosses a threshold,
  // best-effort via `navigator.getBattery`). The ticker only runs while some
  // enabled routine uses one of those triggers, so a tab with no such routine
  // does no timer work at all.
  if (typeof window !== 'undefined') {
    watchBattery();
    syncRoutineTicker();
    useRoutinesStore.subscribe(() => {
      watchBattery();
      syncRoutineTicker();
    });
  }
}

let _tickerId = null;

/** True when an enabled routine has a `schedule` or `battery` trigger. */
export function needsRoutineTicker(routines) {
  return (routines ?? []).some(
    (r) => r.enabled && (r.trigger?.type === 'schedule' || r.trigger?.type === 'battery'),
  );
}

function syncRoutineTicker() {
  const needed = needsRoutineTicker(useRoutinesStore.getState().routines);
  if (needed && _tickerId === null) {
    _tickerId = setInterval(() => {
      fireScheduledRoutines(new Date());
      fireBatteryRoutines();
    }, 20000);
  } else if (!needed && _tickerId !== null) {
    clearInterval(_tickerId);
    _tickerId = null;
  }
}
