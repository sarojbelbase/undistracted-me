/** Blocked sites: the lock, the list and the dialog that adds or changes one. */

export const blockedSites = {
  tab: {
    label: 'Blocked sites',
    elsewhere: {
      title: 'Blocking needs the extension',
      text: 'A website cannot close other sites for you.',
      locked: true,
    },
  },

  rows: {
    'strict-blocking': {
      label: 'Lock the list',
      hint: 'Sites stay blocked, even when you are tempted',
      keywords: 'strict blocking lock prevent',
    },
    'blocked-sites': {
      label: 'Blocked sites',
      title: 'Blocked',
      action: 'Unblock all',
      actionAria: 'Unblock all sites',
      empty: { title: 'Nothing blocked yet', text: 'Close the sites that eat your day, for an hour or for good.' },
      keywords: 'block unblock website domain url distracting social ban list remove clear facebook youtube twitter add timer timed daily limit forever until edit',
    },
  },

  text: {
    locked: { needs: 'strict-blocking', locked: 'You locked the list, so nothing comes off it' },
    status: {
      forever: 'Until you remove it',
      // A daily limit runs over 24 hours from when it was set, not from midnight.
      limitReached: (time) => `Opens again at ${time}`,
      limitUsed: (used, limit) => `${used} of ${limit} used`,
      limit: (limit) => `${limit} a day`,
      timed: (time) => `Until ${time}`,
      left: (time) => `${time} left`,
      ended: 'Ended',
    },
    unblock: { aria: (site) => `Unblock ${site}`, done: (site) => `Unblocked ${site}`, undo: 'Undo' },
    edit: { aria: (site) => `Change ${site}` },
    // A locked list never shortens a block.
    keptOne: (site) => `The list is locked. ${site} stays blocked for longer.`,
    keptMany: (n) => `The list is locked. ${n} sites stay blocked for longer.`,

    add: {
      action: 'Add site',
      title: 'Block a site',
      label: 'Which sites',
      hint: 'Type an address or pick some below',
      address: 'Address',
      placeholder: 'youtube.com',
      pick: 'Tap to pick',
      wrong: (word) => `“${word}” is not a site that can be blocked`,
      chosen: (site, more) => (more > 0 ? `${site} and ${more} more` : site),
      popular: {
        'youtube.com': 'YouTube',
        'facebook.com': 'Facebook',
        'instagram.com': 'Instagram',
        'tiktok.com': 'TikTok',
        'x.com': 'X',
        'reddit.com': 'Reddit',
        'netflix.com': 'Netflix',
        'twitch.tv': 'Twitch',
        'linkedin.com': 'LinkedIn',
        'pinterest.com': 'Pinterest',
      },
    },

    rule: {
      label: 'How long',
      aria: 'How to block it',
      editHint: 'How long it stays blocked',
      kinds: [
        { value: 'timed', label: 'For a while' },
        { value: 'until', label: 'Until' },
        { value: 'daily', label: 'Daily limit' },
        { value: 'forever', label: 'Forever' },
      ],
      // The values are minutes.
      timedAria: 'For how long',
      timed: [
        { value: 30, label: '30 min' },
        { value: 60, label: '1 hour' },
        { value: 120, label: '2 hours' },
        { value: 240, label: '4 hours' },
        { value: 480, label: '8 hours' },
      ],
      dailyAria: 'Time a day',
      daily: [
        { value: 15, label: '15 min' },
        { value: 30, label: '30 min' },
        { value: 60, label: '1 hour' },
        { value: 120, label: '2 hours' },
      ],
      untilAria: 'Blocked until',
      until: (when) => `Closed until ${when}`,
      thenLimit: (limit) => `Then your ${limit} a day count again.`,
      past: 'Pick a time that is still to come',
      dailyFact: 'Open until you have used it up, then closed. Starts over every 24 hours.',
      foreverFact: 'Closed until you take it off the list',
      save: { timed: 'Block', until: 'Block', forever: 'Block', daily: 'Set limit' },
    },
  },
};
