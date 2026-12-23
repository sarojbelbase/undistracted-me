/**
 * Every word the Routines tab shows, keyed by setting or field.
 *
 * To change wording, change it here and nowhere else. An entry that needs a
 * name or a number is a small function.
 */
import { ICON_NAMES, PANEL_NAMES, plural as count } from '../../../constants/copy';

export const ROUTINES_COPY = {
  // ─── The tab ───────────────────────────────────────────────────────────────

  profile: {
    label: 'Profile',
    hint: (total, on) => (total === 0 ? 'No routines' : `${count(total, 'routine')}, ${on} on`),
    aria: 'Routine profile',
  },

  list: {
    title: 'Your routines',
    add: 'New routine',
  },

  empty: {
    title: 'No routines yet',
    text: 'Things that happen on their own, like dark mode at night',
    action: 'New routine',
  },

  templates: {
    title: 'Start from a template',
    workday: { name: 'Start the workday', noteTitle: 'Work time', noteBody: 'Time to start.' },
    winddown: { name: 'Wind down', noteTitle: 'Wind down', noteBody: 'Time to close the day.' },
    lowbattery: { name: 'Low battery', noteTitle: 'Battery low', noteBody: 'Save your work and plug in.' },
    morningtabs: { name: 'Open my morning tabs', group: 'Morning' },
  },

  row: {
    run: 'Run',
    runAria: (name) => `Run ${name}`,
    // The switch already says on or off.
    toggleAria: (name) => name,
    copyName: (name) => `${name} copy`,
  },

  menu: {
    edit: 'Edit',
    run: 'Run now',
    duplicate: 'Duplicate',
    remove: 'Delete',
  },

  status: {
    off: 'Off',
    never: 'Never ran',
    ran: (age) => `Ran ${age}`,
    today: (time) => `Next today at ${time}`,
    tomorrow: (time) => `Next tomorrow at ${time}`,
    later: (day, time) => `Next ${day} at ${time}`,
    unfinished: 'Not set up yet',
  },

  notices: {
    ran: (name) => `Ran ${name}`,
    failed: (name) => `Could not run ${name}. Try again.`,
  },

  result: {
    aria: 'Routine result',
    subtitle: 'Result',
    frame: 'Web page',
    error: (why) => `Could not load this: ${why}`,
    // Why web data did not load, keyed by the code the routine reports.
    reasons: {
      status: (code) => `the site answered with error ${code}`,
      unreadable: 'the link did not send data',
      unreachable: 'the site did not answer',
    },
    unsafe: "This link can't be opened here",
  },

  // ─── The editor ────────────────────────────────────────────────────────────

  editor: {
    newTitle: 'New routine',
    editTitle: 'Edit routine',
    editAria: (name) => `Edit routine: ${name}`,
    subtitle: 'When this happens, do that',
    cancel: 'Cancel',
    save: 'Save',
  },

  name: {
    label: 'Name',
    aria: 'Routine name',
    placeholder: 'Start the workday',
  },

  when: {
    title: 'When',
    aria: 'When it runs',
    types: {
      manual: { label: 'Manual', hint: 'You run it' },
      schedule: { label: 'Schedule', hint: 'At a set time' },
      profile: { label: 'Profile', hint: 'When it turns on' },
      location: { label: 'Location', hint: 'In a city you pick' },
      battery: { label: 'Battery', hint: 'When it runs low' },
      app: { label: 'Website', hint: 'When a site opens' },
    },
  },

  days: {
    label: 'Days',
    none: 'Pick at least one day',
  },

  time: {
    label: 'Time',
    aria: 'Routine time',
    none: 'Pick a time',
  },

  city: {
    label: 'City',
    placeholder: 'Kathmandu',
  },

  site: {
    label: 'Website',
    placeholder: 'github.com',
  },

  battery: {
    label: 'Battery level',
    hint: 'Runs at this level or lower',
    notCharging: 'Only while not charging',
  },

  then: {
    title: 'Then',
    aria: 'What it does',
    add: 'Add action',
    confirm: 'Add',
    cancel: 'Cancel',
    remove: (label) => `Remove ${label}`,
    needsTab: 'Runs when a new tab is open',
    someNeedTab: (labels, n) => `${labels} ${n === 1 ? 'needs' : 'need'} a new tab to be open`,
    types: {
      activateProfile: 'Switch profile',
      setTheme: 'Change theme',
      applyLayout: 'Apply a layout',
      setWidgetVisibility: 'Show or hide widgets',
      toggleFocusSetting: 'Change Focus Mode',
      openTab: 'Open a tab',
      openTabGroup: 'Open a tab group',
      runFlow: 'Run a flow',
      notify: 'Send a notification',
      fetchJson: 'Show web data',
      embedUrl: 'Show a web page',
    },
  },

  // The fields of each action, keyed by the parameter they set.
  params: {
    profileId: { label: 'Profile', aria: 'Profile to switch to', placeholder: 'Choose a profile' },
    fromProfileId: { label: 'Use the layout from', placeholder: 'Choose a profile' },
    show: { label: 'Show or hide', on: 'Show', off: 'Hide' },
    instanceIds: { label: 'Widgets', none: 'No widgets added yet' },
    accent: { label: 'Accent color' },
    mode: { label: 'Theme', light: 'Light', auto: 'Auto', dark: 'Dark' },
    cardStyle: { label: 'Widget style' },
    noChange: 'No change',
    title: { label: 'Title', aria: 'Notification title', placeholder: 'Work time' },
    body: { label: 'Message', aria: 'Notification message', placeholder: 'Time to start' },
    key: { label: 'What to change', aria: 'Focus Mode setting' },
    value: { label: 'On or off', on: 'On', off: 'Off' },
    url: {
      label: 'Link',
      placeholder: 'https://example.com',
      // Under the field, for the actions that bring something back.
      notes: {
        fetchJson: 'You see the result when you run the routine yourself',
        embedUrl: 'You see the page when you run the routine yourself',
      },
      invalid: 'Enter a link, like https://example.com',
    },
    urls: { label: 'Links', placeholder: 'https://example.com', hint: 'One per line' },
    groupTitle: { label: 'Group name (optional)', aria: 'Group name', placeholder: 'Morning' },
  },

  focusKeys: {
    searchBar: 'Search bar',
    tasks: 'Tasks',
    ...PANEL_NAMES,
  },

  icon: {
    label: 'Icon',
    names: ICON_NAMES,
  },

  color: { label: 'Color' },

  // ─── One-line summaries, on a row and on a template ────────────────────────

  summary: {
    nothing: 'Does nothing yet',
    more: (n) => `${n} more`,
    when: {
      manual: 'When you run it',
      profile: 'When this profile turns on',
      city: (city) => `When you are in ${city}`,
      noCity: 'No city set',
      site: (host) => `When ${host} opens`,
      noSite: 'No website set',
      battery: (level) => `At ${level}% battery`,
      noLevel: 'No battery level set',
      charging: ' while charging',
      notCharging: ' while not charging',
      at: (days, time) => `${days} at ${time}`,
      everyDay: 'Every day',
      weekdays: 'Weekdays',
      weekends: 'Weekends',
      noDays: 'No days picked',
      noTime: 'No time set',
    },
    then: {
      profile: (name) => `Switch to ${name}`,
      theme: (look) => `Use ${look}`,
      accent: (name) => name,
      mode: { light: 'light mode', dark: 'dark mode', auto: 'auto mode' },
      cards: (style) => `${style} style`,
      layout: (name) => `Use the layout from ${name}`,
      layoutFrom: (name) => `From ${name}`,
      showWidgets: (n) => `Show ${count(n, 'widget')}`,
      hideWidgets: (n) => `Hide ${count(n, 'widget')}`,
      focusOn: (panel) => `${panel} on`,
      focusOff: (panel) => `${panel} off`,
      turnOn: (panel) => `Turn on ${panel}`,
      turnOff: (panel) => `Turn off ${panel}`,
      tabs: (n) => count(n, 'tab'),
      open: (what) => `Open ${what}`,
      flow: (name) => `Run "${name}"`,
      send: (title) => `Send "${title}"`,
      data: (host) => `Show data from ${host}`,
      page: (host) => `Show ${host}`,
    },
  },
};
