/** Clock: the time format, the extra clocks and the city search. The format options are shared. */

import { BUTTONS } from '../../constants/copy';

export const CLOCK_COPY = {
  clock: { label: 'Clock' },

  extra: {
    label: 'More clocks',
    count: (n) => `${n} of 2`,
    remove: BUTTONS.remove,
    full: 'Remove a clock to add another',
  },

  search: {
    placeholder: 'Search a city or country',
    aria: 'Search a city or country',
    none: 'No matches',
  },
};
