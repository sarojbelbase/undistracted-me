/**
 * Words that Settings and widget panels share, so one thing has one name
 * everywhere. Import it by this full path: the constants index is loaded by
 * every new tab and must not pull words in.
 */

/** The two calendars. List English first. */
export const CALENDAR_NAMES = { ad: 'English (AD)', bs: 'Nepali (BS)' };

/** The first option where a widget can have its own calendar or time format. */
export const FOLLOW_SETTINGS = 'Follow Settings';

/** The calendar of one widget (widgets/CalendarChoice.jsx). */
export const CALENDAR_CHOICE = {
  label: 'Calendar',
  description: 'For the dates here',
};

/** Ready for SegmentedControl and Select. */
export const CLOCK_OPTIONS = [
  { value: '24h', label: '24-hour' },
  { value: '12h', label: '12-hour' },
];

/** A setting that another one decides about, see components/ui/Locked.jsx. */
export const SETTINGS_LOCK = { locked: 'locked', go: (name) => `Go to ${name}` };

/** What Focus Mode can show, by panel id. */
export const PANEL_NAMES = {
  pomodoro: 'Focus timer',
  event: 'Next event',
  occasion: 'Special days',
  stock: 'Stocks',
  spotify: 'Now playing',
};

/** Profile icons, by icon id. */
export const ICON_NAMES = {
  lotus: 'Lotus',
  briefcase: 'Briefcase',
  book: 'Book',
  person: 'Person',
  search: 'Search',
  moon: 'Moon',
  heart: 'Heart',
  star: 'Star',
  home: 'Home',
  music: 'Music',
  gamepad: 'Game controller',
  picture: 'Google picture',
};

/** Where widgets are added and removed (widgets/WidgetCatalog.jsx). */
export const WIDGET_PLACE = 'Widget place';

/**
 * For what the website and phones cannot do (ui/NeedsExtension.jsx). The reason
 * sits with the feature: `elsewhere` in a Settings copy file, `outside` in
 * widgets/catalog/copy.js.
 */
export const EXTENSION = {
  needs: 'Needs the extension',
  get: 'Get the extension',
  onPhone: 'It runs in a browser on your computer.',
};

/** The Settings tab for accounts, so anything that points at it says it right. */
export const ACCOUNTS_TAB = 'Accounts & data';

export const BUTTONS = {
  cancel: 'Cancel',
  save: 'Save',
  add: 'Add',
  remove: 'Remove',
  delete: 'Delete',
  import: 'Import',
  export: 'Export',
  switch: 'Switch',
  showAll: 'Show all',
};

/** The dialog that adds an event, a countdown or an occasion. Each kind has its own words. */
export const ADD_DIALOG = {
  first: 'What and when',
  save: 'Save changes',
};

/** The islands in the top corners (ModeDock). Keep the fact true: see utilities/online.js. */
export const DOCK = {
  modes: 'Modes',
  offline: 'Offline',
  offlineFact: 'No internet. Everything saved on this device still works.',
};

/** Asked before unsaved changes are dropped. */
export const DISCARD = {
  text: 'Discard your changes?',
  keep: 'Keep editing',
  confirm: 'Discard',
};

/** In the ⋯ menu of a widget. The color is there in the Retro style only. */
export const MENU_COPY = {
  color: 'Color',
  autoColor: 'Automatic',
};

/** The line under a widget's name in its settings dialog. */
export const SETTINGS_SUBTITLE = 'Settings';

/** The buttons and dots of a dialog with steps. */
export const STEPS = {
  back: 'Back',
  next: (name) => `Next: ${name}`,
  done: 'Done',
  progress: 'Steps',
  at: (n, total, name) => `Step ${n} of ${total}: ${name}`,
};

/** A dialog that could not load what it shows. */
export const PANEL = {
  title: 'Could not open this',
  text: 'Something went wrong on the way.',
  retry: 'Try again',
  loading: 'Loading',
};

/** "1 step", "2 steps". */
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The account row in a widget's settings: its state, its connect button and where that leads. */
export const ACCOUNT_ROW = {
  connectShort: 'Connect',
  manage: 'Manage',
  as: (who) => (who ? `Connected as ${who}` : 'Connected'),
};

/** What a reorder list says out loud. The name comes from the row's label. */
export const SORTABLE = {
  reorder: (name, n, total) => `Reorder ${name}. Position ${n} of ${total}`,
  moved: (name, n, total) => `${name} moved to position ${n} of ${total}`,
  dropped: (name, n, total) => `${name} dropped at position ${n} of ${total}`,
  grabbed: (name, n, total) => `${name} grabbed at position ${n} of ${total}. Use the arrow keys to move, Space to drop.`,
  at: (name, n, total) => `${name} at position ${n} of ${total}`,
  canceled: (name, n) => `Move canceled. ${name} is back at position ${n}`,
};

/** The bookmark form opened from Quick Access: its title and its button. */
export const SAVE_BOOKMARK = 'Save bookmark';

/** The import and export block that widget settings share. */
export const DATA_TRANSFER = { title: 'Import and export', clear: 'Delete all' };

/** What a two-click button is called after the first click. */
export const CONFIRM_AGAIN = 'Click again to confirm';

/** What a background photo is doing: on the page and in the photo picker. */
export const WALLPAPER = {
  downloading: 'Downloading photo',
  applying: 'Applying',
  failed: 'Could not load this photo',
  offline: 'No internet',
  offlineHint: 'No internet. This photo loads once you are online',
};

/** Arranging the widgets with the keyboard, read out loud. */
export const ARRANGE = {
  keys: 'Arrow keys move it. Shift and an arrow key resize it',
  size: (cols, rows) => `${cols} by ${rows}`,
  at: (col, row) => `Column ${col}, row ${row}`,
  noRoom: 'No room there',
};

// ── Dates written in words (utilities/typedDate.js) ──────────────────────────
export const TYPED_DATE = {
  aria: { date: 'Type a date', datetime: 'Type a date and time', time: 'Type a time', day: 'Type a date' },
  placeholder: { date: 'Jan 31, tomorrow', datetime: 'Dec 12th 5am', time: '4.45pm', day: 'Jan 31' },
  unread: { date: 'Try "Jan 31"', datetime: 'Try "Jan 31 5pm"', time: 'Try "4.45pm"', day: 'Try "Jan 31"' },
  keep: (words) => `Keep “${words}” as text`,
  read: (when) => `${when}, from the name`,
};
