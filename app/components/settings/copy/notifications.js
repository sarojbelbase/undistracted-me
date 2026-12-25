/**
 * Notifications: the main switch and one row per kind. The kind rows are keyed
 * `alert-<id>` (NOTIFICATION_TYPES in constants/defaults.js). Only the Settings
 * chunk loads this, never the service worker.
 */

export const notifications = {
  tab: {
    label: 'Notifications',
    elsewhere: {
      title: 'Notifications need the extension',
      text: 'It can reach you on any tab, even with this page closed.',
      locked: true,
    },
  },

  rows: {
    notifications: {
      label: 'Notifications',
      hint: { on: 'Only for the things you pick below', off: 'All quiet. Turn on to pick which ones you want.' },
      keywords: 'alert popup mute silence quiet disturb browser',
    },
    'alert-events': {
      label: 'Events',
      hint: '5 minutes before, for events you added yourself',
      keywords: 'alert notification reminder calendar',
      needs: 'notifications',
    },
    'alert-occasion': {
      label: 'Special days',
      hint: 'At 9 AM on the day, so you can say something nice',
      keywords: 'alert notification reminder birthday anniversary occasions',
      needs: 'notifications',
    },
    'alert-countdown': {
      label: 'Countdown',
      hint: 'The moment it reaches zero',
      keywords: 'alert notification reminder timer',
      needs: 'notifications',
    },
    'alert-pomodoro': {
      label: 'Focus timer',
      hint: 'When a session ends, so you need not watch the clock',
      keywords: 'alert notification reminder pomodoro session',
      needs: 'notifications',
    },
    'alert-lookaway': {
      label: 'Look Away',
      hint: 'When no open page can show your break',
      keywords: 'alert notification reminder eye break',
      needs: 'look-away',
      locked: 'Look Away is off, so there is no break to tell you about',
    },
    'alert-watcher': {
      label: 'Page Watcher',
      hint: 'When a page you watch changes',
      keywords: 'alert notification reminder watched',
      needs: 'notifications',
    },
    'alert-subscriptions': {
      label: 'Subscriptions',
      hint: 'At 9 AM on the day it renews, so no bill surprises you',
      keywords: 'alert notification reminder renewal',
      needs: 'notifications',
    },
  },

  text: {
    types: 'Notify me about',
    off: { needs: 'notifications', locked: 'Notifications are off. Turn them on and pick what you want.' },
  },
};
