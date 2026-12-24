/** Subscriptions: every word of the card, the dialog, the full page and the settings. */

import { BUTTONS } from '../../constants/copy';

export const SUBSCRIPTIONS_COPY = {
  card: {
    title: 'Subscriptions',
    open: 'Open subscriptions',
    paused: 'Paused',
    more: (n) => `+${n} more`,
    tile: {
      add: 'Add a subscription',
      month: 'a month',
      and: (rest) => `and ${rest}`,
      others: (n) => `and ${n} more currencies`,
    },
  },

  dialog: {
    add: { title: 'Add subscription', submit: 'Add subscription' },
    edit: { title: 'Edit subscription', submit: 'Save changes' },
    what: { label: 'What', hint: 'Pick one or type its name' },
    cost: { label: 'Cost', hint: 'What you pay and when' },
    popular: 'Popular',
    name: 'Name',
    namePlaceholder: 'Netflix, iCloud, gym…',
    price: 'Price',
    currency: 'Currency',
    cycle: 'How often',
    date: 'Next bill',
    /** "In 3 weeks, then every month" */
    then: (when, every) => `${when}, then every ${every}`,
  },

  settings: {
    smallest: { label: 'Smallest size', hint: 'What the 1 by 1 card shows' },
    total: 'Total',
    next: 'Next bill',
  },

  page: {
    title: 'Subscriptions',
    add: 'Add subscription',
    /** Before each sum: with one currency there is nothing to tell apart. */
    sum: 'Per month',
    sumIn: (currency) => `Per month in ${currency}`,
    year: (money) => `${money} a year`,
    perMonth: (money) => `${money} a month`,
    showCurrencies: (n) => `Show all ${n} currencies`,
    showAll: (n) => `Show all ${n}`,
    search: 'Search subscriptions',
    clearSearch: 'Clear search',
    columns: { name: 'Subscription', next: 'Next bill', price: 'Price', actions: 'Actions' },
    paused: 'Paused',
    nothingRuns: 'Everything is paused, so there is nothing to pay',
    pause: 'Pause',
    resume: 'Resume',
    remove: BUTTONS.remove,
    edit: 'Edit',
  },

  /** After a price: "$14 a year". */
  per: { weekly: 'a week', monthly: 'a month', quarterly: 'a quarter', yearly: 'a year' },
  /** After "then every". */
  every: { weekly: 'week', monthly: 'month', quarterly: '3 months', yearly: 'year' },
};
