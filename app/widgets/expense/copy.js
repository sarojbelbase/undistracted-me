/** Expense Tracker: the settings, the file import and the replace dialog. */

import { BUTTONS } from '../../constants/copy';

export const EXPENSE_COPY = {
  currency: { label: 'Currency' },

  period: {
    label: 'Track by',
    options: [
      { value: 'week', label: 'Week' },
      { value: 'month', label: 'Month' },
      { value: 'year', label: 'Year' },
    ],
  },

  budget: {
    label: { week: 'Weekly budget', month: 'Monthly budget', year: 'Yearly budget' },
    placeholder: 'No limit',
  },

  data: {
    import: 'Import CSV',
    export: 'Export CSV',
    note: 'Columns: date, amount, currency, category, note',
    example: 'Download an example',
    clear: 'Delete all expenses',
  },

  replace: {
    aria: 'Replace expenses',
    title: 'Replace your expenses?',
    count: (saved, found) => `${saved} saved, ${found} in the file`,
    warning: (n) => `This replaces ${n === 1 ? 'the 1' : `all ${n}`} you have now. Export first to keep a copy.`,
    cut: (max) => `Only the first ${max} fit.`,
    cancel: BUTTONS.cancel,
    action: 'Replace',
  },

  error: {
    empty: 'This file is empty. Choose another one.',
    columns: "The columns don't match. Download the example to see the order.",
    none: 'No expenses found in this file. Check it against the example.',
    read: 'Could not read this file. Try another one.',
  },
};
