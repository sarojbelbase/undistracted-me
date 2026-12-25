/**
 * Shared constants and pure helpers for the Undistracted Me MCP bridge.
 *
 * This module has no dependencies so its helpers (loopback host and extension
 * origin validation, port resolution) can be unit tested without the MCP SDK
 * or a live socket.
 *
 * @since 4.13.0
 */

export const SERVER_NAME = 'undistracted-me-mcp';
export const SERVER_VERSION = '4.13.0';

/**
 * Ports the bridge tries, in order, when binding its loopback WebSocket
 * server. The first free port wins.
 */
export const PORT_RANGE = [47821, 47822, 47823, 47824, 47825];

/** How often the bridge pings a connected extension (ms). */
export const PING_INTERVAL_MS = 20_000;

/** How long a forwarded tool call waits for the extension to answer (ms). */
export const CALL_TIMEOUT_MS = 30_000;

/** How long a new connection has to prove it knows the token (ms). */
export const AUTH_TIMEOUT_MS = 10_000;

/** File names under the config directory. */
export const TOKEN_FILE = 'token';
export const STATE_FILE = 'state.json';

/**
 * Message returned to an MCP client when a local tool is called but no
 * extension is connected.
 */
export const NO_EXTENSION_MESSAGE =
  'Open a new tab in your browser and turn on AI connections.';

/** Host header values accepted on the loopback WebSocket. */
export const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost']);

// Chrome extension ids are 32 lowercase a-p characters. Firefox uses a random
// per-install UUID as its extension origin.
const CHROME_EXTENSION_ORIGIN_RE = /^chrome-extension:\/\/[a-p]{32}$/;
const FIREFOX_EXTENSION_ORIGIN_RE =
  /^moz-extension:\/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Returns true when the given Host header names the loopback interface.
 * The port is ignored, so "localhost:47821" and "127.0.0.1" both match.
 *
 * @param {string} host
 * @returns {boolean}
 * @since 4.13.0
 */
export function isLoopbackHost(host) {
  const name = String(host || '').split(':')[0].toLowerCase();
  return LOOPBACK_HOSTS.has(name);
}

/**
 * Returns true when the given Origin header is a Chrome or Firefox extension
 * origin. A missing Origin is handled by the caller (it is allowed): only a
 * present, non-matching Origin is rejected. The token is the real gate; this
 * check is defence in depth.
 *
 * @param {string} origin
 * @returns {boolean}
 * @since 4.13.0
 */
export function isAllowedOrigin(origin) {
  const value = String(origin || '');
  return CHROME_EXTENSION_ORIGIN_RE.test(value) || FIREFOX_EXTENSION_ORIGIN_RE.test(value);
}

/**
 * Resolves the port the bridge should bind to. An explicit value in the
 * UM_MCP_PORT environment variable wins; otherwise undefined is returned so
 * the bridge scans PORT_RANGE for the first free port. A value of 0 binds an
 * ephemeral port (used by the tests).
 *
 * @returns {number|undefined}
 * @since 4.13.0
 */
export function resolvePort() {
  const raw = process.env.UM_MCP_PORT;
  if (raw !== undefined && raw !== '') {
    const parsed = Number(raw);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535) return parsed;
  }
  return undefined;
}
