/**
 * About & privacy: the links, the version and what the extension may see.
 *
 * The permission lines are facts: read public/manifest.json and the code that
 * uses a permission before you change one.
 */

export const about = {
  tab: { label: 'About & privacy', hint: 'Version, help, links and permissions', keywords: 'info' },

  rows: {
    'link-help': { label: 'Help', keywords: 'contact question problem issue guide support' },
    'link-feedback': { label: 'Feedback', keywords: 'bug report request idea suggest contact problem issue' },
    'link-changelog': { label: 'What\'s new', keywords: 'changelog release notes updates history' },
    'link-website': { label: 'Website', keywords: 'homepage undistracted' },
    'link-github': { label: 'GitHub', keywords: 'open repository repo star source code' },
    'link-donate': { label: 'Support the project', keywords: 'donate donation sponsor money tip momo' },
    version: { label: 'Version', keywords: 'number update build' },
    permissions: {
      label: 'Permissions',
      readsFact: 'Reads a page only to save, watch, record or run a flow. On YouTube and SoundCloud it also reads what is playing.',
      aiFact: 'AI access is off until you turn it on',
      keywords: 'security tracking access location data safe privacy',
    },
  },

  text: {
    intro: 'A calmer new tab. Free, open source and no account needed.',
    links: { aria: 'Links' },
    newTabNote: '(opens in a new tab)',
    // One line per permission, in the order shown: its name and why it is needed.
    grants: {
      sites: { name: 'Websites', why: 'Block sites, show the Notch and save what you pick' },
      tabs: { name: 'Tabs', why: 'Daily limits, what is playing and your routines' },
      location: { name: 'Location', why: 'Local weather and sunrise times' },
      notifications: { name: 'Notifications', why: 'Reminders, like events and timers' },
      storage: { name: 'Storage', why: 'Keeps your settings and data on this device' },
      menu: { name: 'Right-click menu', why: 'Save, watch or block a page' },
      alarms: { name: 'Alarms', why: 'Breaks, reminders and ending blocks on time' },
      signIn: { name: 'Sign-in', why: 'Google or Spotify, only when you connect' },
      topSites: { name: 'Top sites', why: 'Sites you visit most' },
      idle: { name: 'Idle', why: 'Pauses breaks and daily limits while you are away' },
      tabGroups: { name: 'Tab groups', why: 'Routines that open tabs together' },
    },
  },
};
