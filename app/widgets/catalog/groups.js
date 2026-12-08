/**
 * Catalogue information architecture for the Widgets dialog.
 *
 * The registry's own `category` (time / planning / info / tools) is a build-time
 * label with four lumps, two of them catch-alls ("info", "tools"). People do not
 * shop for widgets by those words; they shop by what they want on the tab. So
 * the dialog groups by intent, in six small groups (3 to 4 widgets each, well
 * inside the 7 +/- 2 an eye can scan), plus two views that are not categories:
 * All, and On canvas (what you already have).
 *
 * The mapping lives here, not in 21 config.js files, so regrouping never
 * touches a widget. A widget this table has never heard of (a future one) is
 * placed by its legacy `category` instead of disappearing.
 *
 * Keep this module pure: no React, no DOM.
 */

export const CATALOG_GROUPS = [
  {
    id: 'time',
    label: 'Time & date',
    blurb: 'See the day at a glance.',
    types: ['clock', 'dateToday', 'calendar', 'progress'],
  },
  {
    id: 'focus',
    label: 'Focus',
    blurb: 'Stay on one thing at a time.',
    types: ['pomodoro', 'tasks', 'notes'],
  },
  {
    id: 'plan',
    label: 'Plan ahead',
    blurb: "Know what's coming up.",
    types: ['events', 'occasions', 'countdown'],
  },
  {
    id: 'money',
    label: 'Money',
    blurb: 'Spending, markets and renewals.',
    types: ['expense', 'stock', 'subscriptions'],
  },
  {
    id: 'info',
    label: 'Info & media',
    blurb: 'Weather, news and what is playing.',
    types: ['weather', 'rss', 'dailys', 'media'],
  },
  {
    id: 'links',
    label: 'Links & saves',
    blurb: 'Shortcuts, saved text and watched pages.',
    types: ['bookmark', 'quickAccess', 'pocket', 'watcher'],
  },
];

/** Where an unlisted widget goes, by its legacy registry category. */
const LEGACY_CATEGORY_TO_GROUP = {
  time: 'time',
  planning: 'plan',
  info: 'info',
  tools: 'links',
};

const GROUP_BY_TYPE = new Map(
  CATALOG_GROUPS.flatMap((g) => g.types.map((type) => [type, g.id])),
);

/** Group id for a registry widget (never undefined). */
export const groupIdOf = (widget) =>
  GROUP_BY_TYPE.get(widget.type) ?? LEGACY_CATEGORY_TO_GROUP[widget.category] ?? 'links';

/** Group definition by id. */
export const groupById = (id) => CATALOG_GROUPS.find((g) => g.id === id);

/**
 * Registry widgets bucketed by group, in the group's own order, so the page
 * reads as the table above reads. Unlisted widgets trail their group.
 *
 * @returns {Array<{group: object, widgets: object[]}>} Only non-empty groups.
 */
export function bucketWidgets(registry) {
  return CATALOG_GROUPS.map((group) => {
    const members = registry.filter((w) => groupIdOf(w) === group.id);
    const order = new Map(group.types.map((t, i) => [t, i]));
    members.sort((a, b) => (order.get(a.type) ?? 99) - (order.get(b.type) ?? 99));
    return { group, widgets: members };
  }).filter((b) => b.widgets.length > 0);
}

/** Does a widget match a search query (title, description, group name)? */
export function matchesQuery(widget, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const group = groupById(groupIdOf(widget));
  return `${widget.title} ${widget.description ?? ''} ${group?.label ?? ''}`
    .toLowerCase()
    .includes(q);
}
