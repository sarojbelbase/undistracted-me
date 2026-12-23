/**
 * The frame of the Settings dialog: its name, the rail's group names and the
 * search field. Each tab keeps its own words in the other files here.
 */
import { plural } from '../../../constants/copy';

export const shell = {
  dialog: {
    title: 'Settings',
    aria: 'Settings',
    close: 'Close settings',
    sections: 'Settings sections',
  },

  /** The rail's group names, by the `group` of each tab (settingsTabs.js). */
  groups: {
    newTab: 'New tab',
    browsing: 'While browsing',
    automation: 'Automation',
  },

  search: {
    label: 'Search settings',
    placeholder: 'Search settings',
    clear: 'Clear search',
    results: 'Matching settings',
    none: 'No settings match',
    found: (n) => `${plural(n, 'setting')} found`,
    empty: {
      title: (query) => `No settings match "${query}"`,
      text: 'Try another word. Each widget has its own settings too.',
    },
  },
};
