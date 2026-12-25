/**
 * Notch: the small bar on every site and what it shows. The item rows are keyed
 * by their module id (constants/notch.js). Only the Settings chunk loads this,
 * never the content script.
 */

export const notch = {
  tab: {
    label: 'Notch',
    elsewhere: {
      title: 'The notch needs the extension',
      text: 'It sits on the sites you visit. A website cannot put it there.',
      locked: true,
    },
  },

  rows: {
    notch: {
      label: 'Notch',
      hint: 'A small bar on every site, quiet until you need it',
      keywords: 'strip pill island overlay top',
    },
    'notch-position': {
      label: 'Position',
      hint: 'The edge of the page it sits on',
      aria: 'Notch position',
      keywords: 'top bottom left right side edge place move',
      needs: 'notch',
    },
    'notch-open-on': {
      label: 'Opens on',
      hint: { hover: 'Point at it and it opens', click: 'Never opens by accident' },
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
      hint: {
        peek: 'Pops up for a few seconds, then gets out of the way',
        dot: 'Only a small dot, so nothing breaks your focus',
        off: 'Nothing shows on the page',
      },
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
      hint: { cozy: 'Easy to read', compact: 'Covers a little less of the page' },
      options: [
        { value: 'cozy', label: 'Normal' },
        { value: 'compact', label: 'Slim' },
      ],
      keywords: 'density cozy compact height slim small',
      needs: 'notch',
    },
    'notch-module-pomodoro': {
      label: 'Focus timer',
      hint: 'How long is left in your session',
      keywords: 'module pomodoro session',
      needs: 'notch',
    },
    'notch-module-events': {
      label: 'Events',
      hint: 'What is next and when',
      keywords: 'module next upcoming soon',
      needs: 'notch',
    },
    'notch-module-tasks': {
      label: 'Tasks',
      hint: 'What is left to do, overdue ones first',
      keywords: 'module due',
      needs: 'notch',
    },
    'notch-module-alerts': {
      label: 'Recent notifications',
      hint: 'The ones you may have missed',
      keywords: 'module recent alerts',
      needs: 'notch',
    },
    'notch-module-media': {
      label: 'Now playing',
      hint: 'Pause or skip without looking for the tab',
      keywords: 'module audio video media music controls',
      needs: 'notch',
    },
    'notch-module-budget': {
      label: 'Time on this site',
      hint: 'How much of your daily limit is left',
      keywords: 'module',
      needs: 'notch',
    },
    'notch-module-date': {
      label: 'Date',
      hint: 'Today, in Nepali, English or both',
      keywords: 'module nepali english',
      needs: 'notch',
    },
    'notch-module-weather': {
      label: 'Weather',
      hint: 'The temperature and the sky right now',
      keywords: 'module conditions forecast',
      needs: 'notch',
    },
    'notch-module-topSites': {
      label: 'Top sites',
      hint: 'The sites you visit most, one click away',
      keywords: 'module most visited',
      needs: 'notch',
    },
    'notch-module-bookmarks': {
      label: 'Bookmarks',
      hint: 'Your saved pages, one click away',
      keywords: 'module saved pages',
      needs: 'notch',
    },
    'notch-module-actions': {
      label: 'Quick actions',
      hint: 'Save, watch or block the page you are on. Always first.',
      keywords: 'module save watch block',
      needs: 'notch',
    },
    'notch-module-countdown': {
      label: 'Countdown',
      hint: 'Time left to the nearest one',
      keywords: 'module',
      needs: 'notch',
    },
    'notch-module-rain': {
      label: 'Rain sound',
      hint: 'Covers the noise around you',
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
      hint: 'The way it came. Position and hidden sites stay.',
      action: 'Reset',
      keywords: 'default restore layout',
      needs: 'notch',
    },
  },

  text: {
    off: { needs: 'notch', locked: 'The notch is off. Turn it on to set it up.' },
    items: 'What to show',
    hiddenOn: 'Sites where you want the whole page to yourself',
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
      block: 'Block this site',
    },
  },
};
