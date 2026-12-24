/**
 * The Widget place's words (app/widgets/WidgetCatalog.jsx), by widget id.
 * A widget's own name stays in its config.js.
 *
 * `keywords` are for search only: the old words a line no longer uses, so a
 * search for them still finds the widget.
 */

import { EXTENSION, WIDGET_PLACE } from '../../constants/copy';

export const CATALOG_COPY = {
  title: WIDGET_PLACE,
  railAria: 'Widget categories',
  all: 'All',
  added: 'Added',
  categories: 'Categories',
  buyMomo: 'Buy Me Momo',
  count: (n) => `${n} added`,
  search: 'Search widgets',
  clearSearch: 'Clear search',
  allAdded: 'You have every widget',
  moreToAdd: (n) => `${n} more to add`,
  addAll: 'Add all',
  removeAll: 'Remove all',
  removeAllAria: 'Remove all widgets',
  done: 'Done',
  results: 'Results',
  matching: (n, query) => `${n} matching “${query}”`,
  noResults: { title: 'No widgets found', text: 'Try another word' },
  empty: { title: 'No widgets yet' },
  browse: 'Browse widgets',

  /** Where a widget works. Every card says it, wherever you read it. */
  works: {
    everywhere: 'Works everywhere',
    extension: EXTENSION.needs,
  },
  /** What is left on the website and on phones, for a widget with `outside: "part"`. */
  outside: {
    media: 'Web and phones: Spotify only',
    pocket: 'Web and phones: add by hand',
  },
  stepper: {
    aria: (name) => `Number of ${name} widgets`,
    add: 'Add',
    remove: 'Remove one',
  },
  announce: {
    added: (name) => `${name} added.`,
    removed: (name) => `${name} removed.`,
    addedMany: (n) => `${n} widgets added.`,
    removedAll: 'All widgets removed.',
  },

  groups: {
    time: { label: 'Time & date' },
    focus: { label: 'Focus' },
    plan: { label: 'Plan ahead' },
    money: { label: 'Money', keywords: 'spending markets renewals' },
    info: { label: 'Info & media' },
    links: { label: 'Links & saves' },
  },

  /** The line under each widget's name. */
  about: {
    clock: 'Time here and in two more cities',
    dateToday: "Today's date in English or Nepali",
    progress: 'How much of the day, week or year is gone',
    countdown: 'Time until or since a date you pick',
    events: 'What is next on your calendar',
    calendar: 'This month in English or Nepali dates',
    pomodoro: 'Work, take a break and hear the rain',
    notes: 'Quick notes',
    weather: 'Weather and forecast',
    bookmark: 'One link you open often',
    quickAccess: 'Sites you visit most',
    media: 'See and control what is playing',
    stock: 'Stock prices from NEPSE and abroad',
    occasions: 'Birthdays and anniversaries',
    dailys: 'A quote, joke or fact',
    rss: 'Headlines from sites you pick',
    expense: 'What you spend and where it goes',
    pocket: 'Links and text saved from any page',
    tasks: 'Your tasks and Google Tasks in one list',
    watcher: 'Tells you when a page changes',
    subscriptions: 'What renews next and what it costs',
  },

  keywords: {
    clock: 'time zones',
    dateToday: 'today display',
    progress: 'visual bar',
    countdown: 'count down events milestones',
    events: 'upcoming today events',
    calendar: 'monthly',
    pomodoro: 'pomodoro session',
    notes: 'sticky',
    weather: 'local',
    bookmark: 'quick access bookmarks',
    quickAccess: 'quick access top visited dock',
    media: 'media music spotify browser controls',
    stock: 'international watchlist',
    occasions: 'occasions special',
    dailys: 'dailys daily interesting',
    rss: 'RSS news feed',
    expense: 'expense tracker track daily expenses summaries',
    pocket: 'save anywhere',
    tasks: 'local',
    watcher: 'watch pages notified',
    subscriptions: 'track recurring renewals',
  },
};
