/** Tasks: the card, the full list and the add dialog. */

import { BUTTONS, plural } from '../../constants/copy';

export const TASKS_COPY = {
  name: 'Tasks',
  card: {
    open: 'Open tasks',
    add: 'Add task',
    left: (n) => (n === 1 ? 'task left' : 'tasks left'),
    done: 'Completed',
    allDone: 'All done',
    none: 'No tasks yet',
    addOne: 'Tap to add one',
  },
  lists: { google: 'Google', local: 'Local', nav: 'Task lists' },
  expanded: {
    google: 'Google tasks',
    local: 'Local tasks',
    search: 'Search tasks',
    results: 'Search results',
    found: (n) => plural(n, 'result'),
    clear: 'Clear search',
    connect: 'Connect Google Tasks',
    loading: 'Loading tasks',
    refresh: 'Check for new tasks',
    updated: (age) => `Updated ${age}`,
  },
  dialog: {
    add: { title: 'New task', subtitle: 'What needs doing' },
    edit: { title: 'Edit task', subtitle: 'Change anything about it' },
    task: { label: 'Task', placeholder: 'Send the invoice' },
    due: { label: 'Due date', clear: 'Clear due date', clearShort: 'Clear' },
    list: { label: 'List', hint: 'Google tasks are on your other devices too' },
    note: { label: 'Note', placeholder: 'Anything to remember about it' },
    submit: 'Add task',
    save: 'Save changes',
    busy: 'Saving…',
  },
  failed: {
    title: 'Google did not answer',
    text: 'Your tasks could not load. Try again in a moment.',
    retry: 'Try again',
    add: 'Google did not save it. Try again or pick “Local”.',
    addOffline: 'No internet. Pick “Local” to save it on this device.',
    change: 'Google did not save that change. Try again.',
  },
  deleted: (title) => `Deleted “${title}”`,
  undo: 'Undo',
  cancel: BUTTONS.cancel,
};
