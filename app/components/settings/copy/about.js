/**
 * About & privacy: the links, the version and what the extension may see.
 *
 * The permission lines are facts: read public/manifest.json and the code that
 * uses a permission before you change one.
 */

export const about = {
  tab: { label: 'About & privacy', hint: 'Version, help, links and permissions', keywords: 'info' },

  rows: {
    'link-help': { label: 'Help', hint: 'Stuck? Start here', keywords: 'contact question problem issue guide support' },
    'link-feedback': { label: 'Feedback', hint: 'Tell us what is broken or missing', keywords: 'bug report request idea suggest contact problem issue' },
    'link-changelog': { label: 'What\'s new', hint: 'What changed in each version', keywords: 'changelog release notes updates history' },
    'link-website': { label: 'Website', hint: 'For the friend who asks what this is', keywords: 'homepage undistracted' },
    'link-github': { label: 'GitHub', hint: 'See how it is made or help out', keywords: 'open repository repo star source code' },
    'link-donate': { label: 'Support the project', hint: 'Buy the maker a plate of momo', keywords: 'donate donation sponsor money tip momo' },
    version: { label: 'Version', keywords: 'number update build' },
    memory: {
      label: 'Memory',
      keywords: 'ram heap tabs storage speed performance slow heavy usage space',
    },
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
    memory: {
      thisTab: 'This tab',
      allTabs: 'All new tabs',
      background: 'Background helper',
      openTabs: 'Open tabs',
      saved: 'Saved here',
      computer: 'This computer',
      heap: 'Heap',
      pictures: 'Pictures',
      about: (size) => `about ${size}`,
      counted: 'What the extension can count',
      of: (used, reserved) => `${used} of ${reserved}`,
      noHeap: 'Pictures only. This browser does not share the rest',
      open: (n) => `${n} open`,
      shared: (n) => `The heap is shared by all ${n} new tabs`,
      awake: 'Awake',
      asleep: 'Asleep',
      awakeHint: 'Runs reminders and blocking. Its memory is not shown',
      asleepHint: 'Wakes up only when there is something to do',
      tabsIn: (tabs, windows) => `${tabs} in ${windows} ${windows === 1 ? 'window' : 'windows'}`,
      savedHint: 'Your settings and data on this device',
      deviceHint: 'A rough figure from the browser',
      orMore: (size) => `${size} or more`,
      // Where each browser shows what a page really takes.
      real: {
        chrome: 'Drawing the page takes more. Chrome’s task manager shows it all',
        firefox: 'Drawing the page takes more. Type about:processes to see it all',
      },
      copy: 'Copy details',
      copied: 'Copied',
      copyFailed: 'Could not copy',
      report: { version: 'Version', browser: 'Browser', saved: 'Saved here', device: 'Computer memory' },
    },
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
