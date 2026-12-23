/**
 * Notifications: the main switch and one row per kind. The kind rows are keyed
 * `alert-<id>` (NOTIFICATION_TYPES in constants/defaults.js). Only the Settings
 * chunk loads this, never the service worker.
 */

export const notifications = {
  tab: { label: 'Notifications' },

  rows: {
    notifications: {
      label: 'Notifications',
      hint: { off: 'Turn on to pick which ones' },
      keywords: 'alert popup mute silence quiet disturb browser',
    },
    'alert-events': {
      label: 'Events',
      hint: '5 minutes before an event you added',
      keywords: 'alert notification reminder calendar',
      needs: 'notifications',
    },
    'alert-occasion': {
      label: 'Occasions',
      hint: 'At 9 AM on the day',
      keywords: 'alert notification reminder birthday anniversary',
      needs: 'notifications',
    },
    'alert-countdown': {
      label: 'Countdown',
      hint: 'When it reaches zero',
      keywords: 'alert notification reminder timer',
      needs: 'notifications',
    },
    'alert-pomodoro': {
      label: 'Pomodoro',
      hint: 'When a session ends',
      keywords: 'alert notification reminder focus timer',
      needs: 'notifications',
    },
    'alert-lookaway': {
      label: 'Look Away',
      hint: 'When no open page can show the break',
      keywords: 'alert notification reminder eye break',
      needs: 'notifications',
    },
    'alert-watcher': {
      label: 'Page Watcher',
      hint: 'When a page changes',
      keywords: 'alert notification reminder watched',
      needs: 'notifications',
    },
    'alert-subscriptions': {
      label: 'Subscriptions',
      hint: 'At 9 AM on the day it renews',
      keywords: 'alert notification reminder renewal',
      needs: 'notifications',
    },
  },

  text: { types: 'Notify me about' },
};
