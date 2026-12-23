/** Notes: the settings that drive the top bar in Note Mode. The calendar names are shared. */

import { CALENDAR_NAMES } from '../../constants/copy';

export const NOTES_COPY = {
  section: 'In Note Mode',

  clock: { label: 'Clock and date' },
  weather: { label: 'Weather' },

  calendar: {
    label: 'Calendar',
    options: [
      { value: 'gregorian', label: CALENDAR_NAMES.ad },
      { value: 'bikramSambat', label: CALENDAR_NAMES.bs },
    ],
  },
};
