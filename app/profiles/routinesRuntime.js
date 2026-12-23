/**
 * Routines runtime: executes a routine's actions and fires `profile`-triggered
 * routines when a profile activates.
 *
 * This is the single place that knows how to turn a routine's `actions` into
 * real device state. It reads and writes the Zustand stores directly (never the
 * React tree), so it can run from a profile activation (via a store
 * subscription), from a manual "Run" in the Studio, or from the in-page
 * schedule ticker.
 *
 * Trigger coverage (Phase 1):
 *   - `manual`   : the Studio's Run button calls `runManualRoutine`.
 *   - `profile`  : `initRoutinesRuntime` subscribes to active-id changes on the
 *                  profiles store, so a profile's `profile` routines run however
 *                  it activates (`applyProfile` manual/MCP/routine, or the
 *                  service worker writing `um_profile_active`). A re-entrancy
 *                  guard breaks activate-cycles.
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
import { useWidgetInstancesStore } from '../store/useWidgetInstancesStore';
import { setInstanceShown } from './widgetVisibility';
import { applyProfile, APPLY_SOURCES } from './applier';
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

// ─── Re-entrancy guard ────────────────────────────────────────────────────────
// A `profile` routine whose `activateProfile` action switches to another profile
// (which in turn has its own `profile` routines) must not loop forever. The flag
// stays set until every currently-dispatching routine finishes, so a nested
// activation is dropped rather than recursed.
let _runningProfileRoutines = false;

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
// Every open tab sees the same profile, city and battery changes. What reaches
// outside the tab is run by one of them, what only changes the page by each.

const OUTSIDE_ACTION_TYPES = ['openTab', 'openTabGroup', 'runFlow', 'notify'];
/** These change the profile in use. */
const IN_PROFILE_ACTION_TYPES = ['applyLayout', 'setWidgetVisibility'];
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

function dispatchActivateProfile(params) {
  const profileId = typeof params.profileId === 'string' ? params.profileId : '';
  if (!profileId) return { type: 'activateProfile', ok: false, detail: 'No profile selected' };
  const result = applyProfile(profileId, { source: APPLY_SOURCES.ROUTINE });
  return {
    type: 'activateProfile',
    ok: result.ok,
    detail: result.error ?? profileId,
  };
}

function dispatchSetWidgetVisibility(params) {
  const ids = Array.isArray(params.instanceIds)
    ? params.instanceIds.filter((id) => typeof id === 'string')
    : [];
  const show = params.show !== false;
  if (ids.length === 0) return { type: 'setWidgetVisibility', ok: true, detail: 'No widgets' };

  const store = useProfilesStore.getState();
  const profile = store.profiles.find((p) => p.id === store.activeId);
  if (!profile) return { type: 'setWidgetVisibility', ok: false, detail: 'No active profile' };

  const allIds = useWidgetInstancesStore.getState().instances.map((i) => i.id);
  let widgets = profile.widgets;
  for (const id of ids) widgets = setInstanceShown(widgets, id, allIds, show);
  store.updateProfile(profile.id, { widgets });

  const verb = show ? 'Showed' : 'Hid';
  return { type: 'setWidgetVisibility', ok: true, detail: `${verb} ${ids.length} widget${ids.length === 1 ? '' : 's'}` };
}

function dispatchApplyLayout(params) {
  const fromId = typeof params.fromProfileId === 'string' ? params.fromProfileId : '';
  const store = useProfilesStore.getState();
  if (!fromId) return { type: 'applyLayout', ok: false, detail: 'No source profile' };
  const source = store.profiles.find((p) => p.id === fromId);
  if (!source) return { type: 'applyLayout', ok: false, detail: 'Unknown profile' };
  if (store.activeId === fromId) return { type: 'applyLayout', ok: true, detail: 'Already applied' };

  // Copying the Default profile's (empty) layout clears the override, returning
  // the active profile to the global "All profiles" layout.
  store.setProfileLayout(store.activeId, source.widgets.layouts);
  return { type: 'applyLayout', ok: true, detail: `Applied ${source.name}'s layout` };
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
 * Start a flow from a routine. A routine you run yourself (the Studio's Run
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

function dispatchOpenTabGroup(params) {
  const urls = sanitizeUrlList(params.urls);
  const title = typeof params.title === 'string' ? params.title.trim() : '';
  if (urls.length === 0) return { type: 'openTabGroup', ok: false, detail: 'No URLs' };
  if (typeof chrome === 'undefined' || !chrome.tabs?.create) { // eslint-disable-line no-undef
    return { type: 'openTabGroup', ok: false, detail: 'Tabs unavailable' };
  }
  // Fire-and-forget: open one tab per URL, then group when the API exists
  // (Chromium). On Firefox `chrome.tabs.group` is absent, so the tabs simply
  // stay open ungrouped. Never throws.
  (async () => {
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
    const res = await fetch(url);
    if (!res.ok) return { type: 'fetchJson', ok: false, url, detail: 'status', status: res.status };
    const data = await res.json();
    return { type: 'fetchJson', ok: true, url, data };
  } catch (err) {
    // An answer that is not data fails in res.json(), anything else in fetch().
    const detail = err instanceof SyntaxError ? 'unreadable' : 'unreachable';
    return { type: 'fetchJson', ok: false, url, detail };
  }
}

/** Dispatch a single action to its handler. Returns a result descriptor. */
async function dispatchAction(action, opts = {}) {
  const params = action?.params && typeof action.params === 'object' ? action.params : {};
  switch (action?.type) {
    case 'activateProfile':
      return dispatchActivateProfile(params);
    case 'setWidgetVisibility':
      return dispatchSetWidgetVisibility(params);
    case 'applyLayout':
      return dispatchApplyLayout(params);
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
 * Run every action in a routine, in order, returning a result descriptor per
 * action (`{ type, ok, detail?, url?, data? }`). `fetchJson` actions are
 * awaited; every other action completes synchronously.
 *
 * @param {Object} routine A normalized routine.
 * @param {{manual?:boolean}} [opts] `manual` when the user pressed Run.
 * @returns {Promise<Object[]>} One result per action.
 */
export async function runRoutineActions(routine, opts = {}) {
  const actions = Array.isArray(routine?.actions) ? routine.actions : [];
  const results = [];
  let refused = false; // the switch was refused (Strict mode): wrong profile in use
  for (const action of actions) {
    const result = refused && IN_PROFILE_ACTION_TYPES.includes(action.type)
      ? { type: action.type, ok: false, detail: 'The profile did not switch' }
      : await dispatchAction(action, opts);
    refused ||= action.type === 'activateProfile' && !result.ok;
    results.push(result);
  }
  return results;
}

/**
 * Run a routine manually (the Studio's Run button). Alias of `runRoutineActions`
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
 * Run every enabled `profile`-triggered routine on the given profile. Fire-and-
 * forget and guarded against re-entrancy so an `activateProfile` action cannot
 * recurse into another profile's routines mid-dispatch.
 *
 * @param {string} profileId Id of the profile that just activated.
 */
export function runProfileRoutines(profileId) {
  if (_runningProfileRoutines) return;
  const { profiles } = useProfilesStore.getState();
  // Leaving a profile frees its routines: coming back to it is a new switch.
  for (const other of profiles) {
    if (other.id === profileId) continue;
    for (const routine of other.routines ?? []) {
      if (routine.trigger?.type === 'profile') release(routine.id);
    }
  }
  const profile = profiles.find((p) => p.id === profileId);
  if (!profile) return;
  const routines = (profile.routines ?? []).filter(
    (r) => r.enabled && r.trigger.type === 'profile',
  );
  if (routines.length === 0) return;

  _runningProfileRoutines = true;
  Promise.all(routines.map((routine) => runTriggered(routine).catch(() => {}))).finally(() => {
    _runningProfileRoutines = false;
  });
}

/** Fire every enabled `schedule` routine that is due this minute, once. */
function fireScheduledRoutines(now) {
  const profiles = useProfilesStore.getState().profiles ?? [];
  // In the extension the worker runs these actions, open tabs or not.
  const inExtension = Boolean(globalThis.chrome?.runtime?.id);
  for (const profile of profiles) {
    for (const routine of profile.routines ?? []) {
      if (!routine.enabled || routine.trigger.type !== 'schedule') continue;
      if (!isRoutineScheduleDue(routine.trigger, now)) continue;
      const minute = now.getTime() - now.getSeconds() * 1000 - now.getMilliseconds();
      if (_lastFired.get(routine.id) === minute) continue;
      _lastFired.set(routine.id, minute);
      // The switch is made here too: what follows it acts on the profile in use.
      const actions = inExtension
        ? routine.actions.filter((a) => a.type === 'activateProfile' || !SW_ROUTINE_ACTION_TYPES.includes(a.type))
        : routine.actions;
      if (actions.length) runTriggered({ ...routine, actions }).catch(() => {});
    }
  }
}

/** Fire every enabled `location` routine whose stored city matches `city`. */
function fireLocationRoutines(city) {
  const profiles = useProfilesStore.getState().profiles ?? [];
  for (const profile of profiles) {
    for (const routine of profile.routines ?? []) {
      if (!routine.enabled || routine.trigger.type !== 'location') continue;
      if (!isRoutineLocationDue(routine.trigger, city)) continue;
      runTriggered(routine).catch(() => {});
    }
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
  const profiles = useProfilesStore.getState().profiles ?? [];
  for (const profile of profiles) {
    for (const routine of profile.routines ?? []) {
      if (!routine.enabled || routine.trigger.type !== 'battery') continue;
      const due = isRoutineBatteryDue(routine.trigger, level, charging);
      const before = _batteryDue.get(routine.id);
      if (due === before) continue;
      _batteryDue.set(routine.id, due);
      if (due) fireBattery(routine, before === undefined).catch(() => {});
      else release(`battery:${routine.id}`).catch(() => {});
    }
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
  const profiles = useProfilesStore.getState().profiles ?? [];
  const wanted = profiles.some((p) => (p.routines ?? []).some((r) => r.enabled && r.trigger?.type === 'battery'));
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
 * its helpers do not start a ticker or subscribe to the event bus.
 *
 * @since 4.12.0
 */
export function initRoutinesRuntime() {
  if (_initialized) return;
  _initialized = true;

  // `profile` trigger: run a profile's routines whenever the active id changes,
  // however the switch arrived (manual/MCP/routine via `applyProfile`, or a
  // service-worker schedule write adopted by `receiveActiveId`).
  useProfilesStore.subscribe((state, prevState) => {
    // A page catching up on load is not a switch happening now.
    if (state.activeId !== prevState.activeId && !useProfilesStore.adopting) runProfileRoutines(state.activeId);
  });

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

  // `battery` trigger: best-effort via `navigator.getBattery` (deprecated but
  // still available in Chromium). React to its level/charging events when
  // present, and poll on the ticker below as a fallback. Never throws when the
  // API is absent.
  // `schedule` and `battery` triggers: tick every 20s and fire anything newly
  // due (schedule on the minute; battery when it first crosses a threshold).
  // The ticker only runs while some enabled routine uses one of those
  // triggers, so a tab with no such routine does no timer work at all.
  if (typeof window !== 'undefined') {
    watchBattery();
    syncRoutineTicker();
    useProfilesStore.subscribe((state, prevState) => {
      if (state.profiles === prevState.profiles) return;
      watchBattery();
      syncRoutineTicker();
    });
  }
}

let _tickerId = null;

/** True when an enabled routine has a `schedule` or `battery` trigger. */
export function needsRoutineTicker(profiles) {
  for (const profile of profiles ?? []) {
    for (const routine of profile.routines ?? []) {
      if (!routine.enabled) continue;
      const type = routine.trigger?.type;
      if (type === 'schedule' || type === 'battery') return true;
    }
  }
  return false;
}

function syncRoutineTicker() {
  const needed = needsRoutineTicker(useProfilesStore.getState().profiles);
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
