/**
 * Notch: the small bar on every site and what it shows. The item rows are keyed
 * by their module id (constants/notch.js). Only the Settings chunk loads this,
 * never the content script.
 */

export const notch = {
  tab: { label: 'Notch' },

  rows: {
    notch: {
      label: 'Notch',
      hint: 'A small bar on every site. Look Away breaks show here too.',
      keywords: 'strip pill island overlay top',
    },
    'notch-position': {
      label: 'Position',
      aria: 'Notch position',
      keywords: 'top bottom left right side edge place move',
      needs: 'notch',
    },
    'notch-open-on': {
      label: 'Opens on',
      options: [
        { value: 'hover', label: 'Hover' },
        { value: 'click', label: 'Click' },
      ],
      keywords: 'open on trigger expand',
      needs: 'notch',
    },
    // The screen says "Notifications". Search needs the longer name, so that
    // the main Notifications switch stays first for that word.
    'notch-alerts': {
      label: 'Notch notifications',
      title: 'Notifications',
      hint: { peek: 'Pops up for a few seconds', dot: 'Only a dot, no pop-up' },
      options: [
        { value: 'peek', label: 'Show' },
        { value: 'dot', label: 'Dot' },
        { value: 'off', label: 'Off' },
      ],
      keywords: 'alerts peek popup notification mute',
      needs: 'notch',
    },
    'notch-density': {
      label: 'Size',
      options: [
        { value: 'cozy', label: 'Normal' },
        { value: 'compact', label: 'Slim' },
      ],
      keywords: 'density cozy compact height slim small',
      needs: 'notch',
    },
    'notch-module-pomodoro': {
      label: 'Pomodoro',
      keywords: 'module focus timer session',
      needs: 'notch',
    },
    'notch-module-events': {
      label: 'Events',
      keywords: 'module next upcoming soon',
      needs: 'notch',
    },
    'notch-module-tasks': {
      label: 'Tasks',
      hint: 'Overdue ones first',
      keywords: 'module due',
      needs: 'notch',
    },
    'notch-module-alerts': {
      label: 'Recent notifications',
      keywords: 'module recent alerts',
      needs: 'notch',
    },
    'notch-module-media': {
      label: 'Now playing',
      hint: 'From a YouTube or SoundCloud tab',
      keywords: 'module audio video media music controls',
      needs: 'notch',
    },
    'notch-module-budget': {
      label: 'Time on this site',
      hint: 'Only on sites with a daily limit',
      keywords: 'module',
      needs: 'notch',
    },
    'notch-module-date': {
      label: 'Date',
      keywords: 'module nepali english',
      needs: 'notch',
    },
    'notch-module-weather': {
      label: 'Weather',
      keywords: 'module conditions forecast',
      needs: 'notch',
    },
    'notch-module-topSites': {
      label: 'Top sites',
      keywords: 'module most visited',
      needs: 'notch',
    },
    'notch-module-bookmarks': {
      label: 'Bookmarks',
      keywords: 'module saved pages',
      needs: 'notch',
    },
    'notch-module-actions': {
      label: 'Quick actions',
      keywords: 'module save watch hide',
      needs: 'notch',
    },
    'notch-module-countdown': {
      label: 'Countdown',
      hint: 'The nearest one',
      keywords: 'module',
      needs: 'notch',
    },
    'notch-module-rain': {
      label: 'Rain sound',
      keywords: 'module ambient play pause',
      needs: 'notch',
    },
    'notch-hidden-on': {
      label: 'Hidden on',
      action: 'Show on all',
      chipAria: (site) => `Show on ${site}`,
      keywords: 'hide website exclude exception show again sites',
      needs: 'notch',
    },
    'notch-reset': {
      label: 'Reset Notch',
      hint: 'Keeps its position and hidden sites',
      action: 'Reset',
      keywords: 'default restore layout',
      needs: 'notch',
    },
  },

  text: {
    items: 'What to show',
    someFit: (n) => `The first ${n} fit in one row. The rest are under More.`,
    more: 'More',
    empty: { title: 'Nothing here yet', text: 'Turn something on below' },
    offGroup: 'Off',
    itemOptions: { aria: (name) => `${name} options` },
    // The settings under each item (content/notchOptions.js holds the choices).
    options: {
      idle: 'Show a start button',
      count: 'How many',
      dueOnly: 'Only due and overdue',
      dates: {
        label: 'Show',
        options: [
          { value: 'both', label: 'Both' },
          { value: 'ne', label: 'Nepali' },
          { value: 'en', label: 'English' },
        ],
      },
      save: 'Save to Pocket',
      watch: 'Watch this page',
      hide: 'Hide on this site',
    },
  },
};
