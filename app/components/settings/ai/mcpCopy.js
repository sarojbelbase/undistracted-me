/**
 * Commands and the status logic for the AI access tab. The words a person reads
 * are in copy/ai.js, so they can be reviewed as one piece.
 *
 * The old tab leaked implementation names into the UI: "block_site,
 * save_to_pocket, activate_profile" in a hint, raw `list_blocked_sites` strings
 * in the activity list. People do not think in tool names. TOOL_GROUP maps each
 * of the local bridge tools to the access group that governs it, and
 * describeTool turns its name into a human phrase.
 *
 * @since 5.1.0
 */
import { ai } from '../copy/ai';

/** Access groups, in display order. Their words come from copy/ai.js. */
export const ACCESS_GROUPS = ['blocking', 'pocket', 'events', 'profiles', 'subscriptions'].map((key) => ({
  key,
  title: ai.rows[`ai-group-${key}`].label,
  reads: ai.text.groups[key].reads,
  changes: ai.text.groups[key].changes,
}));

/** bridge tool name → access group, for the icon in the activity list. */
const TOOL_GROUP = {
  list_blocked_sites: 'blocking',
  block_site: 'blocking',
  list_pocket_folders: 'pocket',
  search_pocket: 'pocket',
  save_to_pocket: 'pocket',
  list_upcoming_events: 'events',
  list_profiles: 'profiles',
  activate_profile: 'profiles',
  list_subscriptions: 'subscriptions',
  add_subscription: 'subscriptions',
};

/** Falls back to a de-snake-cased name so an unknown future tool still reads. */
export function describeTool(tool) {
  return {
    group: TOOL_GROUP[tool] ?? null,
    text: ai.text.activity.tools[tool] ?? String(tool).replace(/_/g, ' '),
  };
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
 * @returns {'off' | 'needs-pairing' | 'waiting' | 'connected' | 'error' | 'refused' | 'replaced'}
 */
export function deriveConnection(config, status) {
  if (!config.enabled) return 'off';
  if (!config.token) return 'needs-pairing';
  if (status?.state === 'connected') return 'connected';
  if (['error', 'refused', 'replaced'].includes(status?.state)) return status.state;
  return 'waiting';
}
