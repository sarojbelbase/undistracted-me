/** Expense Tracker: the 1 by 1 card, the add dialog, the settings and the file import. */

export const EXPENSE_COPY = {
  tile: {
    empty: 'No expenses yet',
    add: 'Tap to add one',
    /** After the sum: "$94 spent this week". */
    spent: { week: 'spent this week', month: 'spent this month', year: 'spent this year' },
  },

  dialog: {
    add: { title: 'Add expense', submit: 'Add expense', hint: 'What you spent and on what' },
    edit: { title: 'Edit expense', submit: 'Save changes', hint: 'Change what you need' },
    amount: 'Amount',
    category: 'Category',
    date: 'Day',
    future: 'This day is still to come',
    note: 'Note',
    notePlaceholder: 'Optional',
  },

  currency: { label: 'Currency', hint: 'Other currencies stay in the list but do not count' },

  period: {
    label: 'Track by',
    hint: 'What the card adds up',
    options: [
      { value: 'week', label: 'Week' },
      { value: 'month', label: 'Month' },
      { value: 'year', label: 'Year' },
    ],
  },

  budget: {
    label: { week: 'Weekly budget', month: 'Monthly budget', year: 'Yearly budget' },
    hint: 'The card shows what is left of it',
    placeholder: 'No limit',
  },

  data: {
    import: 'Import CSV',
    export: 'Export CSV',
    example: 'Download an example',
    clear: 'Delete all expenses',
  },

  replace: {
    aria: 'Replace expenses',
    title: 'Replace your expenses?',
    count: (saved, found) => `${saved} saved, ${found} in the file`,
    warning: (n) => `This replaces ${n === 1 ? 'the 1' : `all ${n}`} you have now. Export first to keep a copy.`,
    cut: (max) => `Only the newest ${max} fit.`,
    action: 'Replace',
  },

  error: {
    empty: 'This file is empty. Choose another one.',
    columns: "The columns don't match. Download the example to see the order.",
    none: 'No expenses found in this file. Check it against the example.',
    read: 'Could not read this file. Try another one.',
    full: 'Could not save these expenses. There is no room left.',
  },
};
