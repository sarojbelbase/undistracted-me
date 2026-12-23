/**
 * Accounts & data: sign-in, sync, backup and reset.
 *
 * Lines that end in `Fact` or `warning` say what is stored or removed. Read the
 * code (syncEngine.js, settingsIO.js) before you change one.
 */
import { ACCOUNTS_TAB, BUTTONS } from '../../../constants/copy';

export const accounts = {
  tab: { label: ACCOUNTS_TAB, hint: 'Google, Spotify, sync, backup and reset', keywords: 'user' },

  rows: {
    'account-google': {
      label: 'Google',
      hint: 'For events, tasks, birthdays and sync',
      keywords: 'account sign in login log out connect disconnect gmail email contacts calendar',
    },
    'account-spotify': {
      label: 'Spotify',
      hint: 'See and control what is playing',
      missing: 'Not available in this version',
      missingError: 'Spotify is not available in this version',
      keywords: 'account sign in login log out connect disconnect music media now playing',
    },
    sync: {
      label: 'Sync',
      onFact: 'Settings, widgets and events match on all your devices, through your own Google Drive',
      offFact: 'Connect Google to have the same settings and widgets on every device',
      webFact: 'Sync works only in the browser extension',
      partFact: 'Some things stay on this device, like your blocked list and expenses',
      keywords: 'google drive cloud device computer transfer',
    },
    'sync-notes': { label: 'Sync notes', keywords: 'drive cloud text', needs: 'sync' },
    'sync-pocket': {
      label: 'Sync Pocket',
      keywords: 'drive cloud pocket entries saved links snippets folders',
      needs: 'sync',
    },
    export: {
      label: BUTTONS.export,
      hint: 'Save a copy as a file',
      action: BUTTONS.export,
      keywords: 'backup back up download json copy transfer settings widgets',
    },
    import: {
      label: BUTTONS.import,
      warning: 'Replaces what you have now with the file',
      action: BUTTONS.import,
      done: 'Imported. Reloading…',
      failed: 'That file is not a backup. Choose one you exported here.',
      keywords: 'backup restore upload json transfer load file',
    },
    'reset-all': {
      label: 'Reset all settings',
      warning: 'Deletes settings, widgets, events, expenses, profiles and flows, then signs you out. You can\'t undo this.',
      action: 'Reset',
      keywords: 'delete erase remove wipe factory default start over everything clear',
    },
  },

  text: {
    accounts: 'Accounts',
    premium: 'Spotify Premium',
    free: 'Spotify Free',
    connected: 'Connected',
    connect: 'Connect',
    connecting: 'Connecting…',
    disconnect: 'Disconnect',
    connectName: (name) => `Connect ${name}`,
    disconnectName: (name) => `Disconnect ${name}`,

    // Keyed by the codes from signInErrorCode() in utilities/index.js and the Google store.
    signInError: {
      other: 'Could not connect. Try again.',
      offline: 'Could not connect. Check your internet connection.',
      canceled: 'Sign-in was canceled',
      popup: 'The sign-in window was blocked. Allow pop-ups and try again.',
      expired: 'Your sign-in ran out. Sign in again.',
      noPage: 'The sign-in page could not load. Try again later.',
      notSignedIn: 'Sign in to Google first',
      interrupted: 'Sign-in did not finish. Try again.',
      unavailable: 'Google sign-in is not available here',
    },

    status: {
      label: 'Status',
      hint: 'Syncs daily and when you return to a tab',
      action: { idle: 'Sync now', busy: 'Syncing…', done: 'Synced', upToDate: 'Up to date' },
      pulled: 'Got your latest changes',
      pushed: 'Saved your changes',
      both: 'Synced',
      nothing: 'Nothing new to sync',
      offline: 'Could not reach Google Drive. Try again.',
      failed: 'Could not sync. Try again.',
      keptCloud: 'Kept the cloud copy',
      keptDevice: 'Kept this device',
      keptBoth: 'Kept both',
    },

    badge: {
      unavailable: 'Sync unavailable',
      signedOut: 'Not connected',
      paused: 'Sync paused',
      never: 'Not synced yet',
      synced: (age) => `Synced ${age}`,
      justNow: 'just now',
      seconds: (n) => `${n}s ago`,
      minutes: (n) => `${n}m ago`,
      hours: (n) => `${n}h ago`,
      days: (n) => `${n}d ago`,
    },

    conflict: {
      aria: 'Choose what to keep',
      title: 'Which copy to keep?',
      text: 'This device and the cloud have different data',
      close: 'Close',
      device: 'This device',
      cloud: 'Cloud',
      cloudWhen: (time) => `updated ${time}`,
      otherDevice: 'Another device',
      // Merging stamps this device's changes last, so it wins a clash (syncEngine.js).
      both: { label: 'Keep both', hint: 'If both changed the same setting, this device wins' },
      pull: { label: 'Keep the cloud copy', hint: 'Replaces synced data on this device' },
      push: { label: 'Keep this device', hint: 'Replaces the cloud copy' },
    },

    backup: 'Backup and reset',
    backupFact: 'Not in a backup: notes, tasks, bookmarks, Pocket, subscriptions, watched pages, flows and accounts',
  },
};
