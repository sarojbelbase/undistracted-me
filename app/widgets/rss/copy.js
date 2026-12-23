/** News Feed: the settings panel. The layout names stay in constants.js, the card reads them too. */

import { plural } from '../../constants/copy';

export const RSS_COPY = {
  layout: { label: 'Layout' },

  sources: {
    label: 'Sources',
    options: [
      { value: 'presets', label: 'Ready-made' },
      { value: 'custom', label: 'Your own' },
    ],
    last: 'Keep at least one',
  },

  found: (n) => `${plural(n, 'feed')} found`,
  add: (n) => `Add ${plural(n, 'feed')}`,
  selectAll: 'Select all',
  selectNone: 'Deselect all',
  already: 'already added',
  badLink: 'Not a valid link',

  feeds: {
    title: 'Your feeds',
    empty: 'No feeds yet. Import a file from another news app.',
  },

  data: {
    title: 'Import and export',
    export: 'Export OPML',
    import: 'Import OPML',
    example: 'Download an example',
    clear: 'Delete all',
    clearAria: 'Delete all feeds',
  },

  error: {
    title: 'Could not import',
    read: 'Could not read the file. Try again.',
    empty: 'This file is empty. Choose another one.',
    format: 'This is not an OPML file. Choose another one.',
    none: 'No feeds found in this file. Choose another one.',
  },
};
