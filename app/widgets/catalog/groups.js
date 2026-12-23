/**
 * Catalogue information architecture for the Widgets dialog.
 *
 * The registry's own `category` (time / planning / info / tools) is a build-time
 * label with four lumps, two of them catch-alls ("info", "tools"). People do not
 * shop for widgets by those words; they shop by what they want on the tab. So
 * the dialog groups by intent, in six small groups (3 to 4 widgets each, well
 * inside the 7 +/- 2 an eye can scan), plus two views that are not categories:
 * All and Added (what you already have).
 *
 * The mapping lives here, not in 21 config.js files, so regrouping never
 * touches a widget. A widget this table has never heard of (a future one) is
 * placed by its legacy `category` instead of disappearing.
 *
 * Keep this module pure: no React, no DOM.
 */

import { CATALOG_COPY as COPY } from './copy';

// Names and blurbs live in copy.js. `types` lists a group's widgets in display order.
export const CATALOG_GROUPS = [
  { id: 'time', types: ['clock', 'dateToday', 'calendar', 'progress'] },
  { id: 'focus', types: ['pomodoro', 'tasks', 'notes'] },
  { id: 'plan', types: ['events', 'occasions', 'countdown'] },
  { id: 'money', types: ['expense', 'stock', 'subscriptions'] },
  { id: 'info', types: ['weather', 'rss', 'dailys', 'media'] },
  { id: 'links', types: ['bookmark', 'quickAccess', 'pocket', 'watcher'] },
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

/**
 * Does a widget match a search query (title, card line, keywords, group)?
 * From the start of a word only: "news" must not find "renews".
 */
export function matchesQuery(widget, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const startsAWord = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u');
  const group = COPY.groups[groupIdOf(widget)];
  return startsAWord.test([
    widget.title,
    COPY.about[widget.type],
    COPY.keywords[widget.type],
    group.label,
    group.keywords,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase());
}
