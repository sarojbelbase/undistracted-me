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
 *       - widgets    one starter set, commits on Finish (atomic, and Skip leaves
 *                    things alone)
 *       - profiles   commits on Finish, and never auto-activates a profile
 *                    (a blocking profile switching on at first run would be a
 *                    surprise, so the person switches from the dock themselves)
 */
import { WIDGET_REGISTRY } from '../../widgets';
import { CURRENT_PLATFORM } from '../../constants/env';
import { DEFAULT_WIDGET_TYPES } from '../../store/seedWidgetInstances';
import { useWidgetInstancesStore } from '../../store/useWidgetInstancesStore';
import { useProfilesStore } from '../../profiles/useProfilesStore';
import { createPresetProfile } from '../../profiles/defaults';

export { TOUR_MAJOR, majorOf, tourVariantFor } from './tourDue';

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

// ─── Widgets ──────────────────────────────────────────────────────────────────

/**
 * Starter sets: one calm choice in place of a grid with every widget in it.
 * Named for what the new tab is for, not for a kind of person: the Profiles
 * step right after this one does that. Picking widgets one by one belongs in the
 * Widgets dialog, which has previews, descriptions and search.
 *
 * 'everyday' is what a fresh install starts with, so a first run opens with it
 * selected and pressing Next changes nothing.
 *
 * Types must exist in WIDGET_REGISTRY; what cannot run here is filtered at use.
 */
export const WIDGET_SETS = [
  { id: 'minimal', label: 'Minimal', types: ['clock', 'dateToday'] },
  { id: 'everyday', label: 'Everyday', types: DEFAULT_WIDGET_TYPES },
  { id: 'planner', label: 'Planner', types: ['clock', 'calendar', 'events', 'tasks', 'notes'] },
];

/** "Yours": the canvas as it is, for a replayed tour that matches no set. */
export const CURRENT_SET = 'current';

/** Same platform rule the widget catalog applies: hide what cannot run here. */
const isSupportedHere = (widget) =>
  widget.enabled !== false && widget.platforms?.[CURRENT_PLATFORM]?.supported !== false;

const toWidgets = (types) =>
  types.map((type) => WIDGET_REGISTRY.find((w) => w.type === type)).filter((w) => w && isSupportedHere(w));

/** The widgets behind the picked set, in the order the set lists them. */
export const widgetsFor = ({ widgetSet, current }) =>
  toWidgets(WIDGET_SETS.find((s) => s.id === widgetSet)?.types ?? current);

// ─── Selections ───────────────────────────────────────────────────────────────

/** True when the canvas holds exactly the widgets of a set (extra copies count once). */
const isSet = (set, types) => {
  const have = new Set(types);
  const want = toWidgets(set.types);
  return want.length === have.size && want.every((w) => have.has(w.type));
};

/**
 * Start from reality: the set the canvas already shows, or the canvas itself.
 * `startSet` stays put, so Finish can tell a real pick from an untouched step.
 *
 * An empty canvas counts as 'everyday', which is what the canvas view seeds it
 * with: on a first run the two load in parallel and the tour can get here first.
 */
export function initTourState() {
  const current = useWidgetInstancesStore.getState().instances.map((i) => i.type);
  const match = current.length === 0 ? 'everyday' : WIDGET_SETS.find((s) => isSet(s, current))?.id;
  const startSet = match ?? CURRENT_SET;
  return { current, startSet, widgetSet: startSet, profiles: new Set() };
}

/** @param {{ current: string[], startSet: string, widgetSet: string, profiles: Set<string> }} state */
export function tourReducer(state, action) {
  switch (action.type) {
    case 'pickSet':
      return { ...state, widgetSet: action.set };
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
 * Widgets: only when a different set was picked. Remove what is not in it, add
 * one of each type that is missing. Widgets in both stay as they are (position
 * and settings survive). An untouched step never writes: the canvas may have
 * changed in another tab while the tour was open.
 *
 * Profiles: add each chosen preset that does not exist yet. Never activates one.
 *
 * @param {ReturnType<typeof initTourState>} selection
 * @param {'full'|'whatsnew'} variant  whatsnew has no widget step, so it skips widgets
 */
export function commitTour(selection, variant) {
  if (variant === 'full' && selection.widgetSet !== selection.startSet) {
    const store = useWidgetInstancesStore.getState();
    const wanted = new Set(widgetsFor(selection).map((w) => w.type));
    const present = new Set(store.instances.map((i) => i.type));
    for (const { id, type } of store.instances) {
      if (!wanted.has(type)) store.removeInstance(id, { source: 'tour' });
    }
    for (const type of wanted) {
      if (!present.has(type)) store.addInstance(type, { source: 'tour' });
    }
  }

  const profiles = useProfilesStore.getState();
  const have = new Set(profiles.profiles.map((p) => p.id));
  for (const preset of selection.profiles) {
    if (!have.has(createPresetProfile(preset).id)) profiles.addProfile(preset);
  }
}

/**
 * What the funnel events carry: how many, plus which of our own sets (a fixed
 * id, 'current' for a canvas the person built). Never names or content.
 */
export const tourOutcome = (selection, variant) => ({
  ...(variant === 'full' && { widget_set: selection.widgetSet }),
  widgets: widgetsFor(selection).length,
  profiles: selection.profiles.size,
});
