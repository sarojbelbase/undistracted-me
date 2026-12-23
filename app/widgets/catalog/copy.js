/**
 * The Widgets dialog's words (app/widgets/WidgetCatalog.jsx), by widget id.
 * A widget's own name stays in its config.js.
 *
 * `keywords` are for search only: the old words a line no longer uses, so a
 * search for them still finds the widget.
 */

export const CATALOG_COPY = {
  title: 'Widgets',
  railAria: 'Widget categories',
  all: 'All',
  added: 'Added',
  categories: 'Categories',
  buyMomo: 'Buy Me Momo',
  count: (n) => `${n} added`,
  search: 'Search widgets',
  clearSearch: 'Clear search',
  scope: 'Add to',
  scopeThis: 'This profile',
  scopeAll: 'All profiles',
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

  support: {
    none: 'Unavailable',
    limited: 'Limited',
    noneAria: (name) => `${name}: not available here`,
    limitedAria: (name) => `${name}: works in part here`,
    notHere: 'Not available here',
    extensionOnly: 'Only in the browser extension',
  },
  platform: {
    supported: 'Supported',
    notSupported: 'Not supported',
    partial: 'Partial support',
  },
  stepper: {
    aria: (name) => `Number of ${name} widgets`,
    add: 'Add',
    addLimited: 'Add, works in part here',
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
    pomodoro: 'Focus timer with breaks and rain sounds',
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

  /** What a platform cannot do, shown under it when the widget is limited there. */
  limits: {
    events: 'Google Calendar does not refresh in the background',
    occasions: 'Google Contacts does not refresh in the background',
    media: "Can't see what other tabs play",
    pocket: 'Saving from the right-click menu needs the extension',
    quickAccess: 'Needs the browser extension',
    rss: 'Headlines do not refresh in the background',
    watcher: 'Needs the browser extension',
  },

  keywords: {
    clock: 'time zones',
    dateToday: 'display',
    progress: 'visual bar',
    countdown: 'count down events milestones',
    events: 'today events',
    calendar: 'monthly',
    notes: 'sticky',
    weather: 'local',
    bookmark: 'quick access bookmarks',
    quickAccess: 'top visited dock',
    media: 'spotify browser controls',
    stock: 'international watchlist',
    occasions: 'special',
    dailys: 'daily interesting',
    rss: 'RSS news',
    expense: 'track daily expenses summaries',
    pocket: 'save anywhere',
    tasks: 'local',
    watcher: 'watch pages notified',
    subscriptions: 'track recurring renewals',
  },
};
