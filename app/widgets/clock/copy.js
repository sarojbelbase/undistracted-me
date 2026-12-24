/** Clock: the time format, the extra clocks and the city search. The format options are shared. */

import { BUTTONS, CLOCK_OPTIONS, FOLLOW_SETTINGS } from '../../constants/copy';

const hoursAndMinutes = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h}h`, m && `${m}m`].filter(Boolean).join(' ');
};

export const CLOCK_COPY = {
  format: {
    label: 'Time format',
    description: 'For every clock here',
    options: [{ value: 'system', label: FOLLOW_SETTINGS }, ...CLOCK_OPTIONS],
  },

  extra: {
    label: 'More clocks',
    hint: 'Up to two cities under the time',
    remove: (city) => `${BUTTONS.remove} ${city}`,
    /** `ahead` in minutes, from this computer. */
    offset: (ahead) => {
      if (!ahead) return 'Same time';
      return `${hoursAndMinutes(Math.abs(ahead))} ${ahead > 0 ? 'ahead' : 'behind'}`;
    },
  },

  search: {
    placeholder: 'Search a city or country',
    none: 'No city or country by that name',
  },
};
