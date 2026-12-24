/** Special days: the words of the card, its settings and the add form. */

import { BUTTONS, plural } from '../../constants/copy';

/** Asha's, James' */
const of = (name) => `${name}${/s$/i.test(name) ? "'" : "'s"}`;

export const OCCASIONS_COPY = {
  title: 'Special days',

  google: {
    label: 'Google Contacts',
    hint: 'Birthdays of people you know. They stay in this browser.',
    refresh: 'Refresh contacts',
    refused: 'Google did not share your contacts. Try again later.',
    failed: 'Contacts did not load. Try again.',
  },

  // What an occasion is called. The person first, then what it is.
  names: {
    birthday: (name) => `${of(name)} birthday`,
    anniversary: (name) => `${of(name)} anniversary`,
    other: (name) => `${of(name)} special day`,
  },
  types: { birthday: 'Birthday', anniversary: 'Anniversary', other: 'Special day' },
  today: 'Today',
  tomorrow: 'Tomorrow',

  tile: 'Add a birthday', // the smallest card, with nothing on it

  // The people you added, in settings.
  own: {
    title: 'Added by you',
    empty: 'People and dates that are not in your contacts',
    page: (n, total) => `${n} of ${total}`,
    next: 'Next people',
    previous: 'Previous people',
  },

  add: BUTTONS.add,
  addAria: 'Add a special day',
  edit: (name) => `Edit ${name}`,
  editShort: 'Edit',
  remove: (name) => `Remove ${name}`,
  removeShort: BUTTONS.remove,
  removed: (name) => `Removed ${name}`,
  undo: 'Undo',

  // Counting down to one of them on the Countdown widget.
  pin: 'Count down to this',
  unpin: 'Stop counting down',

  form: {
    kind: { label: 'Special day', hint: 'Every year' },
    newTitle: 'New special day',
    editTitle: 'Edit special day',
    subtitle: 'You get a reminder on the day',
    elsewhere: 'It comes back every year',
    submit: 'Add special day',
    type: { aria: 'Kind of day', birthday: 'Birthday', anniversary: 'Anniversary', other: 'Something else' },
    name: {
      birthday: { label: 'Whose birthday', placeholder: 'Asha' },
      anniversary: { label: 'Whose anniversary', placeholder: 'Grandparents' },
      other: { label: 'Name', placeholder: 'Moving day' },
    },
    when: {
      label: 'Date',
      hint: 'The year does not matter',
      next: (days) => (days === 0 ? 'That is today' : `Next one in ${plural(days, 'day')}`),
    },
  },
};
