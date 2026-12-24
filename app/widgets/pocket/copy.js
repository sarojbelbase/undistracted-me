/** Pocket: the card, the list, the dialog and the settings. */

import { BUTTONS, plural } from '../../constants/copy';

export const POCKET_COPY = {
  name: 'Pocket',

  card: {
    open: 'Open Pocket',
    add: 'Save to Pocket',
    area: 'Pocket. Paste to save something',
    none: { label: 'Nothing saved', sub: 'Tap to save' },
    newest: 'Newest save',
    of: (n) => `of ${plural(n, 'save')}`,
  },

  list: {
    search: 'Search your saves',
    all: 'All saves',
    results: 'Search results',
    found: (n) => plural(n, 'result'),
    folder: 'Folder',
    group: 'Group saves by',
    more: 'Show more',
    noResults: { title: 'No matching saves', text: 'Try a different search.', clear: 'Clear search' },
    emptyFolder: { title: 'This folder is empty', text: 'Open the menu of any save to put it in a folder.' },
  },

  dialog: {
    title: 'Save to Pocket',
    subtitle: 'Keep a link or a text for later',
    pasted: 'This is what you pasted',
    text: { label: 'Text or link', placeholder: 'Paste or type something' },
    counter: (n, most) => `${n} of ${most}`,
    kind: { link: 'Saved as a link', sentence: 'Saved as text', paragraph: 'Saved as text', code: 'Saved as code' },
    folder: { label: 'Folder', none: 'No folder' },
    submit: BUTTONS.save,
  },

  settings: {
    folder: { label: 'New saves go to', description: 'When you do not pick a folder yourself', none: 'No folder' },
    wrap: { label: 'Fold long code', description: 'Long lines break instead of scrolling sideways' },
  },

  data: {
    import: BUTTONS.import,
    export: BUTTONS.export,
    example: 'Download an example',
    clear: 'Delete all saves',
    size: (n, size) => `${plural(n, 'save')}, ${size} on this device`,
  },

  imported: (n) => `Added ${plural(n, 'save')}`,

  error: {
    format: 'That file is not from Pocket. Choose one you exported here.',
    read: 'Could not read that file. Try another one.',
  },
};
