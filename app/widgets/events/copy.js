/** Upcoming Events: the Google Calendar row and the add form. */

export const EVENTS_COPY = {
  add: 'New event',
  tile: 'Add an event', // the smallest card, with nothing on it
  all: 'View all',
  open: 'All events',
  refresh: 'Refresh',
  now: 'Now',
  today: 'Today',

  google: {
    label: 'Google Calendar',
    hint: 'Your main calendar. It stays in this browser.',
  },

  list: {
    search: 'Search events',
    sources: 'Where they come from',
    every: 'All',
    own: 'Added by you',
    google: 'Google Calendar',
    past: 'Past',
    found: 'Search results',
    results: (n) => (n === 1 ? '1 result' : `${n} results`),
    noResults: (query) => `Nothing found for "${query}"`,
    clear: 'Clear search',
    more: 'Load more',
    noOwn: { title: 'Nothing added yet', text: 'Use + to add an event.' },
    noGoogle: { title: 'Nothing here yet', text: 'Connect Google Calendar in the settings of this widget.' },
  },

  form: {
    kind: { label: 'Event', hint: 'At a set time' },
    newTitle: 'New event',
    editTitle: 'Edit event',
    subtitle: 'Shows on your calendar too',
    submit: 'Add event',
    name: { label: 'Name', placeholder: 'Design review' },
    when: {
      label: 'When',
      today: 'Today',
      tomorrow: 'Tomorrow',
      other: 'Pick a date',
      noTime: 'Without a time it is for the whole day',
    },
    end: {
      step: 'End time',
      label: 'Lasts',
      aria: 'End date and time',
      none: 'No end',
      30: '30 min',
      60: '1 hour',
      120: '2 hours',
      custom: 'Custom',
      needsStart: 'Set a start time first to pick a length',
      early: 'It ends before it starts',
    },
    at: (day, time) => (time ? `${day} at ${time}` : day),
    until: (when, end) => `${when} to ${end}`,
  },
};
