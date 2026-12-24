/** News Feed: the card, the sources and your own feeds. */

import { plural } from '../../constants/copy';

export const RSS_COPY = {
  card: {
    refresh: 'Look for new stories',
    updated: (age) => `Look for new stories, last updated ${age}`,
    previous: 'Previous story',
    next: 'Next story',
    pause: 'Pause stories',
    play: 'Play stories',
    feeds: (n) => plural(n, 'source'),
    failed: { title: 'Could not load the news', text: 'The sources did not answer.' },
  },

  steps: {
    sources: { label: 'Sources', hint: (n) => (n ? `${plural(n, 'source')} on your card` : 'Pick what you like to read') },
    own: { label: 'Your own', hint: 'Follow any site or blog that has a feed' },
  },

  layout: {
    label: 'Layout',
    description: 'One big story or a list of headlines',
    options: [
      { label: 'Spotlight', value: 'marquee' },
      { label: 'Digest', value: 'brief' },
    ],
  },

  own: {
    link: { label: 'Link of a site or feed', placeholder: 'example.com', add: 'Add', busy: 'Looking…' },
    list: 'Your feeds',
    show: (name) => `Show ${name}`,
    remove: (name) => `Remove ${name}`,
    removed: (name) => `${name} removed`,
    undo: 'Undo',
    empty: 'Nothing here yet. Paste a link above or import a file from another news app.',
    added: (name) => `${name} added`,
    imported: (n, on) => (on < n ? `${plural(n, 'feed')} added, the first ${on} are on` : `${plural(n, 'feed')} added`),
    wrong: {
      link: 'That is not a link. Paste the address of a site.',
      known: 'You have this one already.',
      none: 'No feed found there. Look for a link to its feed on the site.',
      offline: 'No internet. Try again when you are back.',
    },
  },

  data: {
    export: 'Export OPML',
    import: 'Import OPML',
    example: 'Download an example',
  },

  error: {
    read: 'Could not read the file. Try again.',
    empty: 'This file is empty. Choose another one.',
    format: 'This is not an OPML file. Choose another one.',
    none: 'No feeds found in this file. Choose another one.',
    known: 'You have every feed in this file already.',
  },
};
