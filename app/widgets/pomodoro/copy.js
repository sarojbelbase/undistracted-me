/** Focus timer: the timer, its settings and the focus history. */

import { plural } from '../../constants/copy';

/** 75 → "1h 15m" */
export const formatMinutes = (minutes) => {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
};

export const POMODORO_COPY = {
  history: 'Focus history',

  pick: { title: 'Focus timer', text: 'Pick a duration', custom: 'Minutes', start: 'Start' },
  timer: {
    back: 'Back to timer selection',
    reset: 'Reset timer',
    pause: 'Pause timer',
    start: 'Start timer',
    breakPreset: (minutes) => `${minutes || 5}m break`,
  },
  done: {
    focus: 'Session complete',
    break: 'Break complete',
    note: { label: 'Session note', placeholder: 'What did you get done?' },
    startBreak: (minutes) => `Start ${minutes || 5}m break`,
    finish: 'Done',
  },

  /** The 1x1 and 2x1 cards: the time first, then what it is. */
  tile: {
    ready: { label: 'of focus', sub: 'Tap to start', aria: (time) => `Start ${time} of focus` },
    focus: { label: (length) => `left of ${length}`, sub: 'Tap to pause' },
    break: { label: 'left of your break', sub: 'Tap to pause' },
    paused: { label: 'Paused', sub: 'Tap to go on' },
    done: { value: 'Done', focus: 'Session finished', break: 'Break is over', sub: 'Tap to close', aria: 'Finish session' },
  },

  settings: {
    sound: { label: 'Sound', description: 'Rings once when the time is up' },
    rain: { label: 'Rain', description: 'Soft rain while the timer runs' },
    breaks: { label: 'Breaks', description: 'A break starts by itself after each session' },
    breakLength: { label: 'Break length', description: 'Longer ones suit longer sessions' },
  },

  stats: {
    title: 'How it is going',
    today: { label: 'Today', none: 'No session yet', some: (n) => plural(n, 'session') },
    week: {
      label: 'Last 7 days',
      more: (time) => `${time} more than the 7 before`,
      less: (time) => `${time} less than the 7 before`,
      same: 'As much as the 7 before',
      first: 'Your first week',
    },
    streak: {
      label: 'Streak',
      amount: (n) => plural(n, 'day'),
      longest: (n) => `Longest is ${plural(n, 'day')}`,
      record: 'Your longest so far',
      keep: 'Focus today to keep it',
      none: 'Two days in a row make one',
    },
    chart: 'Focus time on each of the last 7 days',
    bar: (day, time) => `${day}: ${time}`,
    nothing: 'no focus',
  },

  list: {
    search: 'Search notes and sessions',
    results: 'Search results',
    found: (n) => plural(n, 'result'),
    allDays: 'Show every day',
    today: 'Today',
    yesterday: 'Yesterday',
    session: 'Focus session',
    stopped: (minutes, length) => `Stopped after ${minutes} of ${length}`,
    more: 'Show more',
    /** Where a session ended, when that was not the card. */
    source: { focus: 'in Focus Mode', note: 'in Note Mode', website: 'on a website' },
    onSite: (host) => `on ${host}`,
  },
  empty: {
    history: {
      title: 'No focus sessions yet',
      text: 'Start a timer here, in Note Mode or on any site. Sessions show up here.',
    },
    search: { title: 'No matching sessions', text: 'Try a word from one of your notes.', clear: 'Clear search' },
    day: { title: 'No sessions that day', text: 'Pick another day above.' },
  },
};
