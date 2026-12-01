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
 *                  new-tab page is open.
 *
 *   // TODO(routines): mirror routines to chrome.storage.local (like
 *   // `_syncProfileSchedules`) and evaluate `schedule` triggers in the service
 *   // worker so scheduled routines also fire with the new-tab page closed.
 *   // TODO(routines): location / app / battery triggers (documented, not built).
 *
 * @since 4.12.0
 */

import { useProfilesStore } from './useProfilesStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useWidgetInstancesStore } from '../store/useWidgetInstancesStore';
import { setInstanceShown } from './widgetVisibility';
import { applyProfile, APPLY_SOURCES } from './applier';
import { notifyUser } from '../utilities/chrome';
import { isRoutineScheduleDue, ROUTINE_FOCUS_KEYS } from './routines';

// ─── Re-entrancy guard ────────────────────────────────────────────────────────
// A `profile` routine whose `activateProfile` action switches to another profile
// (which in turn has its own `profile` routines) must not loop forever. The flag
// stays set until every currently-dispatching routine finishes, so a nested
// activation is dropped rather than recursed.
let _runningProfileRoutines = false;

/** Track the last minute (epoch ms) a scheduled routine fired, to fire once. */
const _lastFired = new Map();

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

async function dispatchFetchJson(params) {
  const url = typeof params.url === 'string' ? params.url.trim() : '';
  if (!url) return { type: 'fetchJson', ok: false, detail: 'No URL' };
  try {
    const res = await fetch(url);
    if (!res.ok) return { type: 'fetchJson', ok: false, url, detail: `HTTP ${res.status}` };
    const data = await res.json();
    return { type: 'fetchJson', ok: true, url, data };
  } catch (err) {
    return { type: 'fetchJson', ok: false, url, detail: err?.message ?? 'Fetch failed' };
  }
}

/** Dispatch a single action to its handler. Returns a result descriptor. */
async function dispatchAction(action) {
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
    case 'embedUrl':
      return { type: 'embedUrl', ok: true, url: typeof params.url === 'string' ? params.url : '' };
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
 * @returns {Promise<Object[]>} One result per action.
 */
export async function runRoutineActions(routine) {
  const actions = Array.isArray(routine?.actions) ? routine.actions : [];
  const results = [];
  for (const action of actions) {
    results.push(await dispatchAction(action));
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
  return runRoutineActions(routine);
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
  const profile = useProfilesStore.getState().profiles.find((p) => p.id === profileId);
  if (!profile) return;
  const routines = (profile.routines ?? []).filter(
    (r) => r.enabled && r.trigger.type === 'profile',
  );
  if (routines.length === 0) return;

  _runningProfileRoutines = true;
  Promise.all(routines.map((routine) => runRoutineActions(routine).catch(() => {}))).finally(
    () => {
      _runningProfileRoutines = false;
    },
  );
}

/** Fire every enabled `schedule` routine that is due this minute, once. */
function fireScheduledRoutines(now) {
  const profiles = useProfilesStore.getState().profiles ?? [];
  for (const profile of profiles) {
    for (const routine of profile.routines ?? []) {
      if (!routine.enabled || routine.trigger.type !== 'schedule') continue;
      if (!isRoutineScheduleDue(routine.trigger, now)) continue;
      const minute = now.getTime() - now.getSeconds() * 1000 - now.getMilliseconds();
      if (_lastFired.get(routine.id) === minute) continue;
      _lastFired.set(routine.id, minute);
      runRoutineActions(routine).catch(() => {});
    }
  }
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
    if (state.activeId !== prevState.activeId) runProfileRoutines(state.activeId);
  });

  // `schedule` trigger: tick every 20s and fire anything newly due on the minute.
  if (typeof window !== 'undefined') {
    setInterval(() => fireScheduledRoutines(new Date()), 20000);
  }
}
