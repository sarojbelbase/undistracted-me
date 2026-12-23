/**
 * Profiles: the list tab and the editor (ProfileStudio.jsx).
 * The tab has no rows with anchors, so search lists the tab itself.
 */
import { BUTTONS, ICON_NAMES, PANEL_NAMES } from '../../../constants/copy';

/** Under the search result and at the top of the tab. */
const HINT = 'One switch for blocked sites, widgets, Focus Mode and breaks';

export const profiles = {
  tab: {
    label: 'Profiles',
    hint: HINT,
    keywords: 'preset work study personal strict schedule workspace',
  },

  rows: {},

  text: {
    // The list.
    intro: HINT,
    strict: {
      on: (name) => `Strict mode is on for ${name}`,
      placeholder: 'Type DISABLE',
      aria: 'Type DISABLE to turn off strict mode',
      how: 'Type DISABLE, then hold the button to turn it off',
      hold: 'Hold for 60 seconds',
      holdAria: 'Hold for 60 seconds to turn off strict mode',
      done: 'Strict mode is off',
    },
    empty: { title: 'No profiles yet' },
    new: { label: 'New profile', subtitle: 'Pick one to start with' },
    inUse: 'In use',
    edit: { aria: (name) => `Edit ${name}` },
    rename: {
      label: 'Rename',
      title: 'Rename profile',
      aria: (name) => `Rename ${name}`,
    },
    remove: BUTTONS.delete,
    name: 'Profile name',
    // The line under each preset in the New profile dialog (profiles/defaults.js).
    presets: {
      work: 'Blocks YouTube, Reddit, X and Facebook. Hides the greeting.',
      study: 'Blocks YouTube, Reddit, X and Facebook. No stocks or music.',
      personal: 'No blocks. Shows events, stocks, music and more.',
      research: 'No blocks. Hides occasions, stocks, music and world clocks.',
      quiet: 'Focus Mode: clock and date only. No notifications or breaks.',
    },

    // The editor.
    editor: {
      title: 'Edit profile',
      aria: (name) => `Edit profile: ${name}`,
      close: 'Close',
      rail: 'Profile sections',
      // One name for the rail and for the top of the page.
      sections: {
        identity: 'Name and look',
        blocking: 'Blocked sites',
        widgets: 'Widgets',
        focus: 'Focus Mode',
        lookAway: 'Look Away',
        schedule: 'Schedule',
        more: 'More',
      },
    },
    icons: ICON_NAMES,
    // Set here, or left to the main settings.
    triState: [
      { value: 'inherit', label: 'Default' },
      { value: 'on', label: 'On' },
      { value: 'off', label: 'Off' },
    ],
    blocking: {
      placeholder: 'reddit.com',
      aria: 'Site to block',
      add: BUTTONS.add,
      removeAria: (site) => `Remove ${site}`,
      mode: {
        aria: 'How long',
        options: [
          { value: 'while-active', label: 'While in use' },
          { value: 'until-schedule-ends', label: 'Until schedule ends' },
        ],
        // Both block until you switch: the end of a schedule only asks you to.
        hint: {
          'while-active': 'Sites stay blocked while you use this profile',
          'until-schedule-ends': 'Sites stay blocked until you switch back',
        },
      },
    },
    widgets: { empty: 'No widgets added yet' },
    focus: {
      note: 'Default follows your main settings',
      panels: PANEL_NAMES,
      toggles: { searchBar: 'Search bar', tasks: 'Tasks', greeting: 'Greeting', worldClocks: 'World clocks' },
      top: { weatherIcon: 'Weather icon', weatherTemp: 'Temperature', date: 'Date', year: 'Year', screenTime: 'Screen time' },
    },
    lookAway: { minutes: 'Minutes', minutesAria: 'Minutes between breaks', unit: 'min' },
    schedule: {
      on: { label: 'Turn on by itself', hint: 'Asks you before it switches back' },
      days: 'Days',
      daysAria: 'Schedule days',
      start: { label: 'Start', aria: 'Start time' },
      end: { label: 'End', aria: 'End time' },
    },
    more: {
      strict: {
        label: 'Strict mode',
        hint: "You can't switch away until you turn it off",
        inUse: 'In use: turn it off from the list of profiles',
      },
      ai: { label: 'Let AI switch to this' },
      quiet: { label: 'Quiet', hint: 'No notifications or breaks' },
    },
  },
};
