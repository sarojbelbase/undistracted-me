/**
 * AI access. The group rows are keyed `ai-group-<key>` (ai/mcpCopy.js, which
 * keeps the commands and the status logic).
 */

export const ai = {
  tab: {
    label: 'AI access',
    elsewhere: {
      title: 'AI access needs the extension',
      text: 'Claude and Cursor talk to it on your computer, not to a website.',
      locked: true,
    },
  },

  rows: {
    'ai-access': {
      label: 'AI access',
      hint: 'Ask Claude or Cursor to block a site or find a saved link',
      keywords: 'mcp bridge chatgpt assistant agent server connect artificial intelligence claude cursor',
    },
    'ai-setup': {
      label: 'Set up',
      hint: { todo: 'Two short steps, once on this computer', done: 'This browser is paired' },
      action: 'Set up',
      again: 'Show steps',
      keywords: 'mcp pairing code token connect install bridge pair',
      needs: 'ai-access',
    },
    'ai-level': {
      label: 'Access',
      hint: {
        read: 'It can look but not change anything',
        write: 'It can block sites, save to Pocket and switch profiles',
      },
      options: [
        { value: 'read', label: 'Read only' },
        { value: 'write', label: 'Make changes' },
      ],
      keywords: 'permission write what ai can do access level',
    },
    'ai-group-blocking': {
      label: 'Blocked sites',
      keywords: 'tools permission blocking',
    },
    'ai-group-pocket': {
      label: 'Pocket',
      keywords: 'tools permission links',
    },
    'ai-group-events': {
      label: 'Events',
      keywords: 'tools permission',
    },
    'ai-group-profiles': {
      label: 'Profiles',
      keywords: 'tools permission',
    },
    'ai-group-subscriptions': {
      label: 'Subscriptions',
      keywords: 'tools permission bills money',
    },
    'ai-activity': {
      label: 'Recent activity',
      keywords: 'log history calls',
      needs: 'ai-access',
    },
  },

  text: {
    off: { needs: 'ai-access', locked: 'AI is off. Turn it on to choose what it may see.' },
    beta: 'Beta',
    // By the connection state that deriveConnection returns.
    status: {
      aria: 'Connection status',
      off: { heading: 'Off', body: 'No AI app can reach this browser' },
      'needs-pairing': { heading: 'Almost there', body: 'Pair this browser to finish' },
      waiting: { heading: 'Waiting for your AI app', body: 'Open Claude Desktop or Cursor' },
      // `time` is the clock time the bridge connected, or empty when unknown.
      connected: { heading: 'Connected', body: (time) => (time ? `Since ${time}` : '') },
      error: { heading: 'Could not reach the bridge', body: 'Check that it still runs in your terminal' },
      refused: { heading: 'That code did not work', body: 'Run the pairing command and paste the new code' },
      replaced: { heading: 'Another browser is connected', body: 'Turn AI access off and on to use this one' },
    },
    // What a screen reader hears for the line of three dots, by state.
    line: {
      off: 'AI access is off.',
      'needs-pairing': 'This browser is not paired with the bridge yet.',
      waiting: 'This browser is paired and waiting for the bridge.',
      connected: 'This browser is connected to the bridge.',
      error: 'This browser could not reach the bridge.',
      refused: 'The bridge did not accept this browser.',
      replaced: 'Another browser is connected to the bridge.',
    },
    nodes: { browser: 'This browser', bridge: 'Bridge', app: 'Your AI app' },
    // The dialog that connects an AI app, step by step.
    setup: {
      title: 'Set up AI access',
      pair: {
        title: 'Pair the bridge',
        hint: 'A small program links this browser and your AI app',
        run: 'Run this in a terminal',
        command: 'Pairing command',
        code: 'Pairing code',
        placeholder: 'Paste the code it shows',
        action: 'Pair',
        paired: 'Paired',
        again: 'Pair again',
      },
      app: {
        label: 'Your AI app',
        hint: 'Last one. After that, choose what it may see.',
        options: [
          { value: 'claude', label: 'Claude Desktop' },
          { value: 'other', label: 'Cursor and others' },
        ],
        how: {
          claude: 'Add this to its config file and open it again',
          other: 'Add a server with this command',
        },
        command: 'Run command',
        config: 'Claude Desktop config',
      },
    },
    forget: { action: 'Forget', aria: 'Forget this pairing' },
    access: {
      title: 'What AI can do',
      // What each group lets an AI change, for the line under the level.
      can: { blocking: 'block sites', pocket: 'save to Pocket', profiles: 'switch profiles', subscriptions: 'add subscriptions' },
      canDo: (what) => (what ? `It can ${what}` : 'It can look but not change anything'),
    },
    groups: {
      blocking: { reads: ['Blocked sites'], changes: ['Block a site'] },
      pocket: { reads: ['Folders', 'Saved items'], changes: ['Save to Pocket'] },
      events: { reads: ['Upcoming events'], changes: [] },
      profiles: { reads: ['Profile list'], changes: ['Switch profile'] },
      subscriptions: { reads: ['Names, amounts and renewal dates'], changes: ['Add a subscription'] },
      capabilities: (name) => `${name} capabilities`,
      canRead: 'Can read:',
      canChange: 'Can change:',
      locked: 'Cannot change (read only):',
    },
    activity: {
      title: 'Recent activity',
      empty: { title: 'Nothing yet', text: 'What AI apps ask for shows up here' },
      failed: 'Failed',
      more: (n) => `Show ${n} more`,
      // By bridge tool name.
      tools: {
        list_blocked_sites: 'Read blocked sites',
        block_site: 'Blocked a site',
        list_pocket_folders: 'Listed Pocket folders',
        search_pocket: 'Searched Pocket',
        save_to_pocket: 'Saved to Pocket',
        list_upcoming_events: 'Read upcoming events',
        list_profiles: 'Read profiles',
        activate_profile: 'Switched profile',
        list_subscriptions: 'Read subscriptions',
        add_subscription: 'Added a subscription',
      },
    },
    copy: { aria: (name) => `Copy ${name}`, done: 'Copied' },
    howItWorks: 'How it works',
    footFact: 'Connects on this device only. Your AI app sees what it asks for.',
  },
};
