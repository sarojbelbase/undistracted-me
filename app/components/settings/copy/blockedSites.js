/** Blocked sites: the lock and the list. A row already carries the tab's name. */

export const blockedSites = {
  tab: { label: 'Blocked sites' },

  rows: {
    'strict-blocking': {
      label: 'Lock the list',
      hint: "Sites can't be removed while this is on",
      keywords: 'strict blocking lock prevent',
    },
    'blocked-sites': {
      label: 'Blocked sites',
      title: 'Blocked',
      action: 'Unblock all',
      actionAria: 'Unblock all sites',
      empty: { title: 'Nothing blocked yet' },
      keywords: 'block unblock website domain url distracting social ban list remove clear facebook youtube twitter add timer timed daily limit forever',
    },
  },

  text: {
    status: {
      forever: 'Forever',
      // A daily limit runs over 24 hours from when it was set, not from midnight.
      limitReached: (time) => `Opens again at ${time}`,
      limitUsed: (used, limit) => `${used} of ${limit} used`,
      limit: (limit) => `${limit} a day`,
      timed: (time) => `Until ${time}`,
      ended: 'Ended',
    },
    unblock: { aria: (site) => `Unblock ${site}` },
    add: { action: 'Add site', placeholder: 'youtube.com', aria: 'Site to block' },
    mode: {
      aria: 'How long',
      options: [
        { value: 'timed', label: 'For a while' },
        { value: 'forever', label: 'Forever' },
        { value: 'daily', label: 'Daily limit' },
      ],
    },
    // The values are minutes.
    timedPresets: [
      { value: 30, label: '30 min' },
      { value: 60, label: '1 hour' },
      { value: 120, label: '2 hours' },
      { value: 240, label: '4 hours' },
      { value: 480, label: '8 hours' },
    ],
    dailyPresets: [
      { value: 15, label: '15 min' },
      { value: 30, label: '30 min' },
      { value: 60, label: '1 hour' },
      { value: 120, label: '2 hours' },
    ],
    foreverAction: 'Block forever',
  },
};
