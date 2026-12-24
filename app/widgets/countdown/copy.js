/** Countdown: the add form and the "which countdown?" question. */

export const COUNTDOWN_COPY = {
  open: 'All countdowns',
  tile: 'Add a countdown', // the small cards, with nothing on them
  add: 'New countdown',
  until: (unit) => `${unit} until`,
  since: (unit) => `${unit} since`,
  since1: 'Since',
  counts: 'Countdown',

  list: {
    all: 'All',
    ahead: 'Counting down',
    behind: 'Counting up',
    past: 'Over',
  },

  form: {
    kind: { label: 'Countdown', hint: 'Days to a date' },
    newTitle: 'New countdown',
    editTitle: 'Edit countdown',
    subtitle: 'Shows in your upcoming events too',
    submit: 'Add countdown',
    name: { label: 'Name', placeholder: 'Summer trip' },
    when: {
      label: 'When',
      aria: 'Date and time',
      hint: 'Pick a past date to count up from it',
      ahead: (left) => `Counts down, ${left} to go`,
      behind: (gone) => `Counts up, ${gone} so far`,
    },
    repeat: {
      label: 'Repeat',
      none: 'Once',
      weekly: 'Weekly',
      monthly: 'Monthly',
      yearly: 'Yearly',
      passed: 'Repeat it to count down to the next one',
      again: 'Starts again each time it gets there',
    },
  },

  pin: {
    title: 'Pin to countdown',
    pick: 'Which countdown should show it?',
    what: 'It takes the place of what is there now',
    aria: 'Countdowns',
    name: (n) => (n === 1 ? 'Countdown' : `Countdown ${n}`),
    now: (title) => `Shows ${title}`,
    free: 'Shows what comes next',
    here: 'Shows this one',
    unpin: 'Tap it again to unpin',
  },
};
