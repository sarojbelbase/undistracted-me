/**
 * Quick Tour model: which steps run, what the person has chosen, and how those
 * choices become real state. No React in here except the stores' getState().
 *
 * Two findings from the audit of the v5.0.0 tour shaped this file:
 *
 *  1. GATING. The old tour showed only when `quickTourSeenVersion === null`,
 *     i.e. on a brand-new install. Everyone upgrading from 4.x never saw the
 *     Profiles step; their only introduction was a one-time hint pill. Now there
 *     are two variants:
 *       'full'     first run, six steps
 *       'whatsnew' upgraders from before TOUR_MAJOR, two steps (Profiles, More)
 *     and null once the current major has been seen.
 *
 *  2. THE TOUR WAS A SLIDESHOW. It told people about accents, widgets and
 *     profiles but let them choose none of it. Now each of those is a decision:
 *       - look, date apply LIVE (they are the preview; reversible in Settings)
 *       - widgets    commits on Finish (atomic, and Skip leaves things alone)
 *       - profiles   commits on Finish, and never auto-activates a profile
 *                    (a blocking profile switching on at first run would be a
 *                    surprise, so the person switches from the dock themselves)
 */
import { WIDGET_REGISTRY } from '../../widgets';
import { CURRENT_PLATFORM } from '../../constants/env';
import { useWidgetInstancesStore } from '../../store/useWidgetInstancesStore';
import { useProfilesStore } from '../../profiles/useProfilesStore';
import { createPresetProfile } from '../../profiles/defaults';

/** The major version that introduced the what's-new variant. */
export const TOUR_MAJOR = 5;

export const TOUR_STEPS = {
  full: [
    { id: 'look', label: 'Look', next: 'Date' },
    { id: 'date', label: 'Date', next: 'Widgets' },
    { id: 'widgets', label: 'Widgets', next: 'Profiles' },
    { id: 'profiles', label: 'Profiles', next: 'Moving around' },
    { id: 'moves', label: 'Moving around', next: 'More' },
    { id: 'more', label: 'More', next: null },
  ],
  whatsnew: [
    { id: 'profiles', label: 'Profiles', next: 'More' },
    { id: 'more', label: 'More', next: null },
  ],
};

export function majorOf(version) {
  const n = Number.parseInt(String(version ?? '').split('.')[0], 10);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Which tour (if any) to show for the stored `quickTourSeenVersion`.
 * @param {string|null|undefined} seenVersion
 * @param {{ whatsNew?: boolean }} [opts]  set whatsNew:false to keep upgraders out
 * @returns {'full'|'whatsnew'|null}
 */
export function tourVariantFor(seenVersion, { whatsNew = true } = {}) {
  if (seenVersion === null || seenVersion === undefined) return 'full';
  if (whatsNew && majorOf(seenVersion) < TOUR_MAJOR) return 'whatsnew';
  return null;
}

// ─── Widgets ──────────────────────────────────────────────────────────────────

export const WIDGET_CATEGORIES = [
  { id: 'time', label: 'Time' },
  { id: 'planning', label: 'Planning' },
  { id: 'info', label: 'Info' },
  { id: 'tools', label: 'Tools' },
];

/**
 * Starter sets. Types must exist in WIDGET_REGISTRY; unsupported ones are
 * filtered per platform at use. Confirm the contents with the owner.
 */
export const WIDGET_PACKS = [
  { id: 'minimal', label: 'Minimal', types: ['clock', 'dateToday'] },
  { id: 'student', label: 'Student', types: ['clock', 'pomodoro', 'notes', 'calendar', 'countdown'] },
  { id: 'builder', label: 'Builder', types: ['clock', 'events', 'notes', 'pocket', 'quickAccess', 'pomodoro'] },
  { id: 'daily', label: 'Daily', types: ['clock', 'weather', 'calendar', 'events', 'rss'] },
];

/** Same platform rule the widget catalog applies: hide what cannot run here. */
export function isSupportedHere(widget) {
  const platform = widget.platforms?.[CURRENT_PLATFORM];
  return widget.enabled !== false && !(platform && platform.supported === false);
}

export const getTourWidgets = () => WIDGET_REGISTRY.filter(isSupportedHere);

// ─── Selections ───────────────────────────────────────────────────────────────

/** Start from reality: whatever widgets are on the canvas right now. */
export function initTourState() {
  const types = useWidgetInstancesStore.getState().instances.map((i) => i.type);
  return { widgets: new Set(types), profiles: new Set() };
}

/** @param {{ widgets: Set<string>, profiles: Set<string> }} state */
export function tourReducer(state, action) {
  switch (action.type) {
    case 'toggleWidget': {
      const widgets = new Set(state.widgets);
      if (widgets.has(action.widget)) widgets.delete(action.widget);
      else widgets.add(action.widget);
      return { ...state, widgets };
    }
    case 'applyPack':
      return { ...state, widgets: new Set(action.types) };
    case 'clearWidgets':
      return { ...state, widgets: new Set() };
    case 'toggleProfile': {
      const profiles = new Set(state.profiles);
      if (profiles.has(action.preset)) profiles.delete(action.preset);
      else profiles.add(action.preset);
      return { ...state, profiles };
    }
    default:
      return state;
  }
}

// ─── Commit ───────────────────────────────────────────────────────────────────

/**
 * Turn the person's choices into real state. Called once, on Finish.
 *
 * Widgets: remove every instance of a deselected type, add one of each newly
 * selected type. Types the person already has and kept are left untouched (their
 * position and settings survive).
 *
 * Profiles: add each chosen preset that does not exist yet. Never activates one.
 *
 * @param {{ widgets: Set<string>, profiles: Set<string> }} selection
 * @param {'full'|'whatsnew'} variant  whatsnew has no widget step, so it skips widgets
 */
export function commitTour(selection, variant) {
  if (variant === 'full') {
    const store = useWidgetInstancesStore.getState();
    const present = new Map();
    for (const { id, type } of store.instances) {
      present.set(type, [...(present.get(type) ?? []), id]);
    }
    for (const [type, ids] of present) {
      if (!selection.widgets.has(type)) ids.forEach((id) => store.removeInstance(id, { source: 'tour' }));
    }
    for (const type of selection.widgets) {
      if (!present.has(type)) store.addInstance(type, { source: 'tour' });
    }
  }

  const profiles = useProfilesStore.getState();
  const have = new Set(profiles.profiles.map((p) => p.id));
  for (const preset of selection.profiles) {
    if (!have.has(createPresetProfile(preset).id)) profiles.addProfile(preset);
  }
}

/** Counts only, never names: safe to send as telemetry. */
export function selectionCounts(selection) {
  return { widgets: selection.widgets.size, profiles: selection.profiles.size };
}
