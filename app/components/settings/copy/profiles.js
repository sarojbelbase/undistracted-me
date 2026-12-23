/**
 * Profiles: the tab, the switcher and the dialogs that add, edit and remove one.
 *
 * Lines that end in `Fact` say what is stored or removed. Read the code
 * (profiles/workspace.js, sync/) before you change one.
 */
import { BUTTONS, ICON_NAMES } from '../../../constants/copy';

export const profiles = {
  tab: {
    label: 'Profiles',
    hint: 'A new tab for each of your Google accounts',
    keywords: 'account google gmail email work personal alias name switch workspace second another',
  },

  rows: {
    'add-profile': {
      label: 'Add profile',
      hint: 'Sign in with another Google account',
      keywords: 'new second other account google gmail work personal connect',
    },
  },

  text: {
    intro: 'Each Google account gets its own new tab: widgets, notes and settings',
    webFact: 'More than one profile works only in the browser extension',
    inUse: 'In use',
    noAccount: 'Not signed in',
    signedOut: 'Signed out',
    signIn: 'Sign in',
    switch: BUTTONS.switch,
    switchTo: (name) => `Switch to ${name}`,
    limit: (n) => `You have ${n} profiles, which is the most there can be`,
    edit: { label: 'Edit', title: 'Edit profile', aria: (name) => `Edit ${name}` },

    // The switcher and the dock.
    switcher: 'Switch profile',
    current: (name) => `Profile: ${name}. Switch profile.`,
    manage: 'Manage',

    add: {
      fact: 'It gets the setup that account synced before. If there is none, it starts fresh.',
      action: 'Continue with Google',
      busy: 'Waiting for Google…',
      busyHint: 'Finish signing in, in the window that opened',
      nameIt: 'Name it',
      done: 'Add and switch',
      adding: 'Adding…',
    },
    existing: {
      title: 'You have that one',
      text: (email, name) => `${email} is already your profile ${name}`,
    },
    other: {
      title: 'That is another account',
      text: (name, email, now) => `${name} belongs to ${email}. You signed in as ${now}.`,
      add: 'Make a new profile',
      use: (name) => `Use it for ${name}`,
    },

    name: 'Name',
    namePlaceholder: 'Work or personal',
    color: 'Colour',
    icon: 'Icon',
    icons: ICON_NAMES,

    remove: {
      label: BUTTONS.remove,
      title: (name) => `Remove ${name}?`,
      fact: 'It goes from this browser only. What it synced stays in its Google Drive. Anything not synced yet is lost.',
    },

    veil: {
      switching: (name) => `Switching to ${name}`,
      joining: (name) => `Getting ${name} ready`,
    },
    failed: 'Could not switch. Nothing has changed.',
  },
};
