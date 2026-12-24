/**
 * Accounts & data: sign-in, sync, backup and reset.
 *
 * Lines that end in `Fact` or `warning` say what is stored or removed. Read the
 * code (sync/, settingsIO.js) before you change one.
 */
import { ACCOUNTS_TAB, BUTTONS } from '../../../constants/copy';

export const accounts = {
  tab: { label: ACCOUNTS_TAB, hint: 'Google, Spotify, sync, backup and reset', keywords: 'user' },

  rows: {
    'account-google': {
      label: 'Google',
      hint: 'Brings in your events, tasks and birthdays',
      elsewhere: 'Brings in your events, tasks and birthdays until you close this tab',
      keywords: 'account sign in login log out connect disconnect gmail email contacts calendar',
    },
    'account-spotify': {
      label: 'Spotify',
      hint: 'See what is playing and skip songs from your new tab',
      elsewhere: 'See what is playing and skip songs until you close this tab',
      missing: 'Not available in this version',
      missingError: 'Spotify is not available in this version',
      keywords: 'account sign in login log out connect disconnect music media now playing',
    },
    sync: {
      label: 'Sync',
      onFact: 'Widgets, settings, events, notes and Pocket stay the same on every device, through your own Google Drive',
      offFact: 'Connect Google to have the same setup on every device',
      webFact: 'Sync needs the extension. Here, everything stays in this browser.',
      partFact: 'Some things stay on this device, like your blocked list and flows',
      keywords: 'google drive cloud device computer transfer notes pocket status',
    },
    'sync-versions': {
      label: 'Earlier versions',
      hint: 'Go back to how things were on an earlier day',
      action: 'See versions',
      keywords: 'restore undo history snapshot go back lost recover',
      needs: 'sync',
    },
    export: {
      label: BUTTONS.export,
      hint: 'Save a copy as a file, just in case',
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
      warning: 'Deletes settings, widgets, events, expenses and flows here, then signs you out. What synced stays in Google Drive.',
      elsewhere: 'Deletes settings, widgets, events, expenses and flows here, then signs you out.',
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
      offline: 'No internet right now. Try again when you are back online.',
      canceled: 'Sign-in was canceled',
      popup: 'The sign-in window was blocked. Allow pop-ups and try again.',
      expired: 'Your sign-in ran out. Sign in again.',
      noPage: 'The sign-in page could not load. Try again later.',
      notSignedIn: 'Sign in to Google first',
      interrupted: 'Sign-in did not finish. Try again.',
      unavailable: 'Google sign-in is not available here',
    },

    /** On the message that says sync stopped. */
    openSync: 'Open',
    /** How sync is doing, by the state in useSyncStore.js. */
    sync: {
      off: 'Only on this device',
      syncing: 'Syncing…',
      synced: (age) => `Synced ${age}`,
      offline: 'Offline. Your changes will sync later.',
      failed: 'Could not sync. It will try again soon.',
      signed_out: 'Google signed you out. Sign in to sync again.',
      no_access: 'Google Drive is not allowed. Sign in again and allow it.',
      full: 'Your Google Drive is full. Free some space to sync.',
      newer: 'Another device has a newer version. Update the extension to sync.',
      label: 'Status',
      signIn: 'Sign in',
      open: 'Open',
    },
    age: {
      justNow: 'just now',
      minutes: (n) => `${n}m ago`,
      hours: (n) => `${n}h ago`,
      days: (n) => `${n}d ago`,
    },

    versions: {
      title: 'Earlier versions',
      subtitle: 'What you have now is kept too',
      empty: 'No earlier versions yet. One is kept each day that something changes.',
      reasons: {
        join: 'Before the first sync',
        daily: 'Start of the day',
        restore: 'Before going back',
      },
      restore: 'Go back',
      restoreAria: (when) => `Go back to ${when}`,
      done: 'Done. Your other devices follow.',
    },

    backup: 'Backup and reset',
    backupFact: 'Not in a backup: notes, tasks, bookmarks, Pocket, subscriptions, watched pages, flows and accounts',
  },
};
