/**
 * Constants and the `um_mcp` storage shape for the extension side of the
 * local MCP bridge.
 *
 * The bridge itself and its storage watch are service-worker only (see
 * bridge.js). The pure constants and `normalizeMcpConfig` here are safe to
 * import from the new-tab page bundle too (the Settings AI-connections tab
 * does, to read the defaults and the loopback origin). Port range, ping and
 * call timeouts mirror the Node bridge (mcp/bridge/src/config.js) so the two
 * ends of the socket agree. The bridge is the server; this module describes
 * the client.
 *
 * @since 4.13.0
 */

/** Ports the bridge binds, in order. The client probes them in this order. */
export const PORT_RANGE = [47821, 47822, 47823, 47824, 47825];

/** How often the bridge pings a connected extension (ms). */
export const PING_INTERVAL_MS = 20_000;

/** How long a forwarded tool call waits for the extension to answer (ms). */
export const CALL_TIMEOUT_MS = 30_000;

/** Per-port socket open + handshake timeout on the client side (ms). */
export const CONNECT_TIMEOUT_MS = 10_000;

/** Initial reconnect delay after a refused or dropped connection (ms). */
export const INITIAL_BACKOFF_MS = 1_000;

/** Cap for exponential reconnect backoff (~30s). */
export const MAX_BACKOFF_MS = 30_000;

/** Close codes the bridge sends (mcp/bridge/src/bridge.js). */
export const CLOSE_AUTH = 4001;
export const CLOSE_REPLACED = 4002;

/** How long a replaced browser waits before it takes the bridge back (ms). */
export const REPLACED_HOLD_MS = 5 * 60_000;

/** Global call rate limit: calls allowed per window. */
export const RATE_LIMIT = 30;

/** Global call rate-limit window (ms). */
export const RATE_WINDOW_MS = 60_000;

/** Largest accepted string argument, in characters. */
export const MAX_STRING_LEN = 1_000;

/** Largest accepted array argument, in items. */
export const MAX_ARRAY_LEN = 100;

/** Result cap applied to untrusted `search_pocket` results. */
export const MAX_RESULTS = 20;

/** Activity ring-buffer size. */
export const ACTIVITY_LIMIT = 50;

/** Extension version reported in the handshake (fallback when the manifest is
 * unreadable). */
export const EXT_VERSION = '5.0.0';

/**
 * Default `um_mcp` state. Lives in chrome.storage.local under
 * STORAGE_KEYS.MCP. The Settings UI (a later task) writes the live values.
 *
 * @since 4.13.0
 */
export const MCP_DEFAULT_STATE = Object.freeze({
  enabled: false,
  token: '',
  allowWrites: false,
  groups: Object.freeze({ blocking: false, pocket: false, events: false, profiles: false, subscriptions: false }),
});

/**
 * Normalizes a possibly partial or stale `um_mcp` value into the full shape.
 * Every field defaults to its off/empty value so a partial write can never
 * leave a group or flag half-set.
 *
 * @param {object|undefined} raw
 * @returns {{ enabled: boolean, token: string, allowWrites: boolean, groups: Record<string, boolean> }}
 * @since 4.13.0
 */
export function normalizeMcpConfig(raw) {
  const g = raw?.groups ?? {};
  return {
    enabled: raw?.enabled === true,
    token: typeof raw?.token === 'string' ? raw.token : '',
    allowWrites: raw?.allowWrites === true,
    groups: {
      blocking: g.blocking === true,
      pocket: g.pocket === true,
      events: g.events === true,
      profiles: g.profiles === true,
      subscriptions: g.subscriptions === true,
    },
  };
}
