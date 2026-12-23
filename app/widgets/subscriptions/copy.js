/** Subscriptions: the spending summary, the list and the display setting. */

export const SUBSCRIPTIONS_COPY = {
  spending: {
    title: 'Spending',
    total: (monthly, yearly) => `${monthly} a month · ${yearly} a year`,
  },

  list: {
    title: 'Subscriptions',
    empty: 'Nothing here yet',
    paused: 'paused',
    next: (date) => `next ${date}`,
  },

  pausedTag: 'Paused',
  add: 'Add subscription',

  display: { title: 'Display' },
  total: {
    label: 'Show monthly total',
    hint: 'Shown on the smallest size instead of the next renewal',
  },
};
