/**
 * Profiles: the tab, the switcher and the dialogs that add, edit and remove one.
 *
 * Lines that end in `Fact` say what is stored or removed. Read the code
 * (profiles/workspace.js, sync/) before you change one.
 */
import { BUTTONS, ICON_NAMES, plural } from '../../../constants/copy';

export const profiles = {
  tab: {
    label: 'Profiles',
    hint: 'A new tab for each of your Google accounts',
    keywords: 'account google gmail email work personal alias name switch workspace second another',
  },

  rows: {
    'add-profile': {
      label: 'Add profile',
      hint: 'Another Google account, its own new tab',
      keywords: 'new second other account google gmail work personal connect',
    },
    'unread-mail': {
      label: 'Unread mail',
      hintFact: 'Shows how many unread emails you have, never what is in them',
      elsewhere: 'Shows how many unread emails you have, until you close this tab',
      keywords: 'gmail inbox email unread mail count number',
    },
    'unread-mail-count': {
      label: 'Count',
      options: [{ value: 'inbox', label: 'Inbox' }, { value: 'all', label: 'All mail' }],
      keywords: 'gmail inbox all email unread mail',
      needs: 'unread-mail',
      locked: 'Unread mail is off, so there is nothing to count',
    },
  },

  text: {
    intro: 'One Google account, one new tab. Switch here or in the top right corner.',
    sharedFact: 'Blocked sites and flows are the same in every profile',

    // What the tab shows while there is only one profile.
    pitch: {
      headline: 'One new tab for home, another for work',
      text: 'A profile is a Google account with its own widgets, notes and look.',
      examples: 'For example',
      personal: { name: 'Personal', what: 'Weather, notes and music' },
      work: { name: 'Work', what: 'Calendar, tasks and stocks' },
      yours: 'Your profile',
      webFact: 'Profiles need the extension. A website can only have one.',
    },

    inUse: 'In use',
    noAccount: 'Not signed in',
    signIn: 'Sign in',
    switch: BUTTONS.switch,
    switchTo: (name) => `Switch to ${name}`,
    limit: (n) => `You have ${n} profiles, which is the most there can be`,
    edit: { label: 'Edit', title: 'Edit profile', aria: (name) => `Edit ${name}` },

    /** What a profile holds: "7 widgets, 3 notes, 12 in Pocket". */
    inside: ({ widgets, notes, pocket }) => [
      plural(widgets, 'widget'),
      notes > 0 && plural(notes, 'note'),
      pocket > 0 && `${pocket} in Pocket`,
    ].filter(Boolean).join(', '),
    // For the profiles that are not in use. The one in use has the sync line.
    lastSynced: (age) => `Last synced ${age}`,
    neverSynced: 'Syncs when you switch to it',

    // The switcher and the island in the corner.
    switcher: 'Switch profile',
    current: (name, problem) => `Profile: ${name}. Switch profile.${problem ? ' Sync needs you.' : ''}`,
    manage: 'Manage',

    add: {
      subtitle: 'Sign in with another Google account',
      points: {
        own: 'It gets its own widgets, notes and look',
        known: 'If that account synced before, its setup comes along',
        safe: 'What you have now stays as it is',
      },
      action: 'Continue with Google',
      busy: 'Waiting for Google…',
      busyHint: 'Finish signing in, in the window that opened',
      nameIt: 'Name your profile',
      done: 'Add and switch',
      adding: 'Adding…',
    },
    existing: {
      title: 'You have that one',
      text: (email, name) => `${email} is already your profile ${name}.`,
    },
    other: {
      title: 'That is another account',
      text: (name, email, now) => `${name} belongs to ${email}. You signed in as ${now}.`,
      question: 'Make a new profile for it or use it here from now on?',
      add: 'Make a new profile',
      use: (name) => `Use it for ${name}`,
    },

    name: 'Name',
    namePlaceholder: 'Work or personal',
    color: 'Color',
    icon: 'Icon',
    icons: ICON_NAMES,

    remove: {
      label: BUTTONS.remove,
      aria: (name) => `Remove ${name}`,
      title: (name) => `Remove ${name}?`,
      action: 'Remove profile',
      goneFact: 'Its widgets, notes and settings go from this browser. Anything not synced yet is lost.',
      keptFact: 'What it synced stays in its Google Drive. Sign in again to get it back.',
      backFact: (home) => `Your new tab goes back to ${home}.`,
    },

    progress: {
      switching: (name) => `Switching to ${name}`,
      joining: (name) => `Getting ${name} ready`,
    },
    failed: 'Could not switch. Nothing has changed.',

    mail: {
      word: 'unread',
      unread: (n) => `${n} unread`,
      none: 'No unread mail',
      open: 'Open Gmail',
      forProfile: (name) => `For ${name}`,
      permissionFact: 'Google calls it “See and edit your email labels”. Only the number is read.',
      signInFirst: 'Sign in first',
      busy: 'Waiting for Google…',
      notAllowed: 'Gmail is not allowed yet',
      allow: 'Allow',
      offline: 'No internet. Try again when you are back online.',
      offlineOn: 'No internet. The count comes back when you are online.',
      failed: 'Could not read your unread count',
      retry: 'Try again',
    },
  },
};
