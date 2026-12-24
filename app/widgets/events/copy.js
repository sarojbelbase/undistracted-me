/** Events: the Google Calendar row and the add form. */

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

  agenda: {
    allDay: 'All day',
    until: (day) => `until ${day}`,
    from: (name) => `From ${name}`,
    repeats: 'Repeats',
    nowUntil: (time) => (time ? `Now, ends ${time}` : 'Now'),
    inTime: (mins) => {
      if (mins < 60) return `in ${mins} min`;
      const rest = mins % 60;
      return rest ? `in ${Math.floor(mins / 60)}h ${rest}m` : `in ${Math.floor(mins / 60)}h`;
    },
    today: 'Today',
    tomorrow: 'Tomorrow',
    declined: 'Declined',
    tentative: 'Tentative',

    summary: {
      left: (n) => (n === 1 ? '1 event left today' : `${n} events left today`),
      nextIn: (when) => `next ${when}`,
      nextAt: (time) => `next at ${time}`,
      onNow: 'one on now',
      clear: 'Nothing more today',
      tomorrow: 'next tomorrow',
      on: (day) => `next on ${day}`,
    },

    // Your answer, shown on the row only when it still needs you.
    yours: { maybe: 'Maybe', waiting: 'Not answered' },

    join: 'Join',
    joinName: (title) => `Join ${title}`,
    copyLink: 'Copy link',
    copied: 'Link copied',
    open: 'Open in Google Calendar',
    edit: 'Edit',
    remove: 'Remove',
    pin: 'Count down to this',
    unpin: 'Unpin',
    pinnedElsewhere: 'Pinned to another countdown',

    guests: (n) => (n === 1 ? '1 guest' : `${n} guests`),
    answers: { yes: 'Yes', maybe: 'Maybe', waiting: 'No answer', no: 'No' },
    counts: { yes: 'yes', maybe: 'maybe', waiting: 'no answer', no: 'no' },
    you: 'You',
    organizer: 'Organizer',
    optional: 'Optional',
    guestList: 'Guests',
    others: (n) => `and ${n} more`,
    shortList: 'Google did not send the whole guest list',

    days: (n) => `${n} days`,
    showMore: 'Show more',
    showLess: 'Show less',
    files: (n) => (n === 1 ? '1 file attached' : `${n} files attached`),
    place: 'Place',
    call: 'Call',
    about: 'Description',
  },

  form: {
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
