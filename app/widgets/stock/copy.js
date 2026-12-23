/** Stock: the market tabs, the picked stocks, the search and its errors. */

import { BUTTONS } from '../../constants/copy';

export const STOCK_COPY = {
  market: {
    aria: 'Stock market',
    options: [
      { value: 'nepse', label: 'NEPSE' },
      { value: 'intl', label: 'International' },
    ],
  },

  picked: {
    label: 'Stocks',
    count: (n) => `${n} of 3`,
    remove: BUTTONS.remove,
  },

  search: {
    placeholder: 'Search a company or ticker',
    hint: 'Try Apple or TSLA',
    none: 'No matches',
  },

  error: {
    load: 'Could not load stocks. Check your connection.',
    search: 'Could not search. Try again.',
  },
};
