/** Pomodoro: the timer, the breaks and the stats. */

import { plural } from '../../constants/copy';

export const POMODORO_COPY = {
  timer: { title: 'Timer' },
  sound: { label: 'Sound when time is up' },
  rain: { label: 'Rain sound', hint: 'Plays while the timer runs' },

  breaks: { title: 'Breaks' },
  autoBreak: { label: 'Auto-start breaks' },
  breakLength: { label: 'Break length' },

  stats: {
    title: 'Stats',
    sessions: 'Sessions',
    streak: { label: 'Streak', amount: (n) => plural(n, 'day') },
    today: { label: 'Today', amount: (n) => `${n} min` },
    week: 'This week',
    empty: 'Finish a session to see your stats',
  },
};
