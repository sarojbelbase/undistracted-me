/**
 * Copy and pure logic for the AI connections tab.
 *
 * Everything a person reads lives here, away from the JSX, so the words can be
 * reviewed as one piece (voice: plain verbs, sentence case, no jargon).
 *
 * The old tab leaked implementation names into the UI: "block_site,
 * save_to_pocket, activate_profile" in a hint, raw `list_blocked_sites` strings
 * in the activity list. People do not think in tool names. TOOL_LABELS maps
 * each of the 8 local bridge tools to a human phrase and to the access group
 * that governs it.
 *
 * @since 5.1.0
 */

/** Access groups, in display order. `reads` and `changes` are plain-language chips. */
export const ACCESS_GROUPS = [
  {
    key: 'blocking',
    title: 'Blocking',
    blurb: 'See your blocked sites and add new ones.',
    reads: ['Blocked sites'],
    changes: ['Block a site'],
  },
  {
    key: 'pocket',
    title: 'Pocket',
    blurb: 'Search what you saved and save new things.',
    reads: ['Folders', 'Saved items'],
    changes: ['Save to Pocket'],
  },
  {
    key: 'events',
    title: 'Events',
    blurb: 'See what is coming up on your calendar.',
    reads: ['Upcoming events'],
    changes: [],
  },
  {
    key: 'profiles',
    title: 'Profiles',
    blurb: 'See your profiles and switch between them.',
    reads: ['Profile list'],
    changes: ['Switch profile'],
  },
];

/** bridge tool name → { group, text } for the activity list. */
export const TOOL_LABELS = {
  list_blocked_sites: { group: 'blocking', text: 'Read blocked sites' },
  block_site: { group: 'blocking', text: 'Blocked a site' },
  list_pocket_folders: { group: 'pocket', text: 'Listed Pocket folders' },
  search_pocket: { group: 'pocket', text: 'Searched Pocket' },
  save_to_pocket: { group: 'pocket', text: 'Saved to Pocket' },
  list_upcoming_events: { group: 'events', text: 'Read upcoming events' },
  list_profiles: { group: 'profiles', text: 'Read profiles' },
  activate_profile: { group: 'profiles', text: 'Switched profile' },
};

/** Falls back to a de-snake-cased name so an unknown future tool still reads. */
export function describeTool(tool) {
  return TOOL_LABELS[tool] ?? { group: null, text: String(tool).replace(/_/g, ' ') };
}

export const BRIDGE_COMMANDS = Object.freeze({
  pair: 'npx undistracted-me-mcp pair',
  run: 'npx undistracted-me-mcp run',
});

/** Claude Desktop config, from mcp/bridge/README.md. Cursor uses the same command. */
export const CLAUDE_CONFIG = JSON.stringify(
  { mcpServers: { 'undistracted-me': { command: 'npx', args: ['undistracted-me-mcp', 'run'] } } },
  null,
  2,
);

/** Landing page for the MCP feature. */
export const MCP_DOCS_URL = 'https://undistracted.me/mcp/';

/** How long after the last tool call the "AI app" end of the line stays lit. */
export const RECENT_CALL_WINDOW_MS = 10 * 60 * 1000;

/**
 * Collapse config + live status into one state the UI can switch on.
 *
 * `status` comes from the `um_mcp_status` key and may be null (bridge off, or a
 * service worker that has not written it yet). With no signal we say "waiting",
 * never "connected": the UI must not claim more than it knows.
 *
 * @param {{ enabled: boolean, token: string }} config
 * @param {{ state: string } | null} status
 * @returns {'off' | 'needs-pairing' | 'waiting' | 'connected' | 'error'}
 */
export function deriveConnection(config, status) {
  if (!config.enabled) return 'off';
  if (!config.token) return 'needs-pairing';
  if (status?.state === 'connected') return 'connected';
  if (status?.state === 'error') return 'error';
  return 'waiting';
}

export const STATE_COPY = {
  off: {
    title: 'Off',
    body: 'No AI app can reach this browser.',
  },
  'needs-pairing': {
    title: 'Almost there',
    body: 'Pair the bridge to finish turning this on.',
  },
  waiting: {
    title: 'Waiting for your AI app',
    body: 'Open Claude Desktop or Cursor. It connects on its own.',
  },
  connected: {
    title: 'Connected',
    body: 'Your AI app can reach this browser.',
  },
  error: {
    title: 'Could not reach the bridge',
    body: 'Check that the bridge is still running in your terminal.',
  },
};

/** Accessible description of the ConnectionLine, one sentence per state. */
export const LINE_LABEL = {
  off: 'AI connections are off.',
  'needs-pairing': 'This browser is not paired with the bridge yet.',
  waiting: 'This browser is paired and waiting for the bridge.',
  connected: 'This browser is connected to the bridge.',
  error: 'This browser could not reach the bridge.',
};
