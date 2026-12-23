/** Pocket: the settings, export and import. */

import { BUTTONS, plural } from '../../constants/copy';

export const POCKET_COPY = {
  display: { title: 'Display' },
  icons: { label: 'Show site icons' },
  wrap: { label: 'Wrap long code lines' },

  saving: { title: 'Saving' },
  folder: { label: 'Save new items to', none: 'No folder' },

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
