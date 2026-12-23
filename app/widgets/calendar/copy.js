/** Calendar: the calendar and the holidays. */

import { CALENDAR_NAMES } from '../../constants/copy';

export const CALENDAR_COPY = {
  calendar: {
    label: 'Calendar',
    options: [
      { value: 'ad', label: CALENDAR_NAMES.ad },
      { value: 'bs', label: CALENDAR_NAMES.bs },
    ],
  },

  holidays: {
    label: 'Holidays',
    options: [
      { value: true, label: 'Show' },
      { value: false, label: 'Hide' },
    ],
  },
};
