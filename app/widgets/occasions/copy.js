/** Occasions: the Google Contacts row, the people you added and the month names. */

import { BUTTONS } from '../../constants/copy';

export const OCCASIONS_COPY = {
  google: {
    label: 'Google Contacts',
    hint: 'Reads birthdays and anniversaries from your contacts',
    privacyFact: 'Never stored on our servers',
  },

  own: {
    title: 'Added by you',
    empty: 'Nobody added yet',
  },

  add: BUTTONS.add,
  remove: (name) => `Remove ${name}`,

  months: [
    { label: 'January', short: 'Jan', value: 1 },
    { label: 'February', short: 'Feb', value: 2 },
    { label: 'March', short: 'Mar', value: 3 },
    { label: 'April', short: 'Apr', value: 4 },
    { label: 'May', short: 'May', value: 5 },
    { label: 'June', short: 'Jun', value: 6 },
    { label: 'July', short: 'Jul', value: 7 },
    { label: 'August', short: 'Aug', value: 8 },
    { label: 'September', short: 'Sep', value: 9 },
    { label: 'October', short: 'Oct', value: 10 },
    { label: 'November', short: 'Nov', value: 11 },
    { label: 'December', short: 'Dec', value: 12 },
  ],
};
