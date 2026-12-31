/** Page Watcher: its rows, its list, its dialog and what its alerts say. */

import { BUTTONS, plural } from '../../constants/copy';

const quote = (text) => `“${text}”`;

export const WATCHER_COPY = {
  name: 'Page Watcher',

  card: {
    open: 'Open Page Watcher',
    add: 'Watch a page',
    none: 'No pages watched',
    addOne: 'Tap to add one',
  },

  /** What a watch is about, after its name. */
  about: {
    price: 'Price',
    word: (word) => quote(word),
    page: 'Anything new',
    part: 'One part',
  },

  /** What a row says. */
  row: {
    was: (text) => `was ${text}`,
    wasText: (text) => `was ${quote(text)}`,
    less: (amount) => `${amount} less`,
    more: (amount) => `${amount} more`,
    appeared: (text) => `Now on the page: ${text}`,
    gone: 'No longer there',
    removed: (text) => `Taken out: ${text}`,
    fresh: (text) => `New: ${text}`,
    others: (n) => `and ${n} more`,
    wordCame: (word) => `${quote(word)} is on the page now`,
    wordLeft: (word) => `${quote(word)} is gone`,
    wordThere: (word) => `${quote(word)} is on the page`,
    wordMissing: (word) => `${quote(word)} is not there yet`,
    missing: 'Not on the page yet',
    quiet: 'Nothing new yet',
    empty: 'The page is empty',
    waiting: 'First look is on its way',
    paused: 'Paused',
    failing: 'Not loading',
  },

  /** Why a page could not be read. */
  problem: {
    offline: 'No internet',
    gone: 'This page no longer exists',
    closed: 'The site does not let us read it',
    site: 'The site has a problem',
    reach: 'Could not reach the site',
  },

  tile: {
    fresh: 'has something new',
    same: (n) => (n === 1 ? 'page watched' : 'pages watched'),
    quiet: 'Nothing changed',
  },

  list: {
    search: 'Search pages',
    add: BUTTONS.add,
    all: 'Watched pages',
    results: 'Search results',
    found: (n) => plural(n, 'result'),
    noResults: { title: 'No matching pages', text: 'Try a different search.' },
    clear: 'Clear search',
    on: (what, host) => `${what} on ${host}`,
    history: 'What changed',
    noHistory: 'Nothing has changed since you added it.',
    checks: (every, age) => (age ? `Looks ${every}, last ${age}` : `Looks ${every}`),
    openPage: 'Open page',
    checkNow: 'Look now',
    checking: 'Looking…',
    pause: 'Pause checks',
    resume: 'Resume checks',
    edit: 'Edit watch',
    remove: 'Delete watch',
    short: { pause: 'Pause', resume: 'Resume', edit: 'Edit', remove: 'Delete' },
  },

  every: {
    5: 'every 5 min',
    15: 'every 15 min',
    30: 'every 30 min',
    60: 'every hour',
    360: 'every 6 hours',
    1440: 'once a day',
  },
  interval: {
    5: 'Every 5 min',
    15: 'Every 15 min',
    30: 'Every 30 min',
    60: 'Every hour',
    360: 'Every 6 hours',
    1440: 'Once a day',
  },

  dialog: {
    add: { title: 'Watch a page', subtitle: 'Get told when it changes' },
    edit: { title: 'Edit watch', subtitle: 'Change what is watched' },
    submit: 'Watch this',
    save: 'Save changes',
    busy: 'Saving…',
    steps: {
      page: { label: 'Page', hint: 'Which page is it' },
      what: { label: 'What to watch', hint: 'Pick what matters on it' },
      check: { label: 'Check', hint: 'This is what we see right now' },
      blind: { label: 'Check', hint: 'Name it and choose how often to look' },
    },
    url: { label: 'Page address', placeholder: 'https://example.com/item', wrong: 'That is not a web address' },
    tabs: { label: 'Or pick an open tab' },
    name: { label: 'Name', placeholder: 'The page title' },
    look: {
      idle: 'Paste the address of the page.',
      busy: 'Opening the page…',
      ok: 'We can read this page',
      failed: 'You can save it anyway. We try again at the next check.',
      retry: 'Try again',
    },
    kinds: {
      label: 'What to watch',
      price: { label: 'The price', now: (price) => `${price} right now`, none: 'No price on this page yet', about: 'When it goes up or down' },
      word: { label: 'A word or sentence', now: 'It is there now. You hear when it goes', none: 'Not there now. You hear when it shows up', about: 'When it shows up or goes away' },
      page: { label: 'Anything new', about: 'New text on the page, not dates or counters' },
      part: { label: 'One part of the page', none: 'Not there right now', about: 'You click it on the page', now: (text) => text },
    },
    word: { label: 'Word or sentence', placeholder: 'In stock' },
    part: {
      pick: 'Pick it on the page',
      again: 'Pick another part',
      late: 'The page adds this part after it opens, so checks cannot see it.',
      code: 'CSS selector',
      codeAdd: 'Set it by hand',
      codePlaceholder: '.price',
      pattern: 'Pattern',
      wrongCode: "That isn't a valid CSS selector.",
      wrongPattern: "That isn't a valid regular expression.",
    },
    every: { label: 'How often', description: 'You get an alert when it changes' },
  },
};
