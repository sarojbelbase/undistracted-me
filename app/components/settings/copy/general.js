/** General: what a new tab opens on, the calendar, the clock and breaks. */

import { CALENDAR_NAMES, CLOCK_OPTIONS } from '../../../constants/copy';

export const general = {
  tab: { label: 'General', hint: 'New tab page, calendar, clock and breaks', keywords: 'basics' },

  rows: {
    'launch-mode': {
      label: 'New tab opens on',
      options: [
        { value: 'canvas', label: 'Widgets' },
        { value: 'note', label: 'Note Mode' },
        { value: 'focus', label: 'Focus Mode' },
      ],
      keywords: 'launch mode startup start default view home page canvas dashboard open',
    },
    calendar: {
      label: 'Calendar',
      options: [
        { value: 'gregorian', label: CALENDAR_NAMES.ad },
        { value: 'bikramSambat', label: CALENDAR_NAMES.bs },
      ],
      keywords: 'date day format nepali nepal bikram sambat common era bs ce ad gregorian miti patro',
    },
    clock: {
      label: 'Clock',
      options: CLOCK_OPTIONS,
      keywords: 'time format am pm 24h 12h',
    },
    'look-away': {
      label: 'Look Away',
      hint: 'Reminds you to rest your eyes',
      options: [
        { value: 'off', label: 'Off' },
        { value: '20', label: '20 min' },
        { value: '30', label: '30 min' },
        { value: '60', label: '1 hour' },
      ],
      action: 'Preview',
      keywords: 'remind every eye strain break interval frequency minutes timer preview pause rest screen health 20',
    },
  },

  text: { dateAndTime: 'Date and time', breaks: 'Breaks' },
};
