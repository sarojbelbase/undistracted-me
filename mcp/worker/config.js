/**
 * Edge policy and limits for the Undistracted Me remote MCP server.
 *
 * Deliberately different from api/_config.js: this Worker serves MCP clients
 * that send no Origin header, so a missing Origin is allowed here. A present
 * Origin must match the Undistracted Me own origins, localhost (which covers
 * the self-hosted MCP Inspector) or the hosted MCP Inspector, otherwise the
 * request is rejected with 403. CORS headers are only emitted for that
 * allowlist.
 *
 * This module has no dependencies and never touches the MCP SDK, so it is
 * importable by unit tests without a Worker.
 *
 * @since 4.12.0
 */

export const SERVER_NAME = 'undistracted-me-mcp';
export const SERVER_VERSION = '1.0.0';

// Max request body size (1 MiB). MCP tool calls are small; anything larger is
// rejected with 413 before it reaches the SDK handler.
export const MAX_BODY_BYTES = 1024 * 1024;

// Upstream (NEPSE provider) fetch timeout.
export const UPSTREAM_TIMEOUT_MS = 10_000;

// NEPSE quote edge-cache TTL in seconds.
export const QUOTE_CACHE_TTL_SECONDS = 60;

// NEPSE company-list edge-cache TTL in seconds (matches api s-maxage=3600).
export const COMPANIES_CACHE_TTL_SECONDS = 3600;

// Own origins (landing + web app) that may send an Origin header.
const OWN_ORIGIN_RE = /^https:\/\/(app\.|www\.)?undistracted\.me$/;

// Local development and the self-hosted MCP Inspector.
const LOCAL_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

// The hosted MCP Inspector origin.
const INSPECTOR_ORIGINS = new Set(['https://inspector.modelcontextprotocol.io']);

/**
 * Returns true when the given Origin is allowed to call this server. A
 * missing Origin is handled by the caller (it is allowed), so callers should
 * only invoke this for requests that actually carry an Origin header.
 *
 * @param {string} origin
 * @returns {boolean}
 * @since 4.12.0
 */
export function isAllowedOrigin(origin) {
  return (
    OWN_ORIGIN_RE.test(origin) ||
    LOCAL_ORIGIN_RE.test(origin) ||
    INSPECTOR_ORIGINS.has(origin)
  );
}

/**
 * CORS headers for an allowed browser origin. Returns an empty object when no
 * Origin is present (non-browser MCP clients need no CORS headers).
 *
 * @param {string|null} origin
 * @param {string} [methods]
 * @returns {Record<string, string>}
 * @since 4.12.0
 */
export function corsHeaders(origin, methods = 'GET, POST, OPTIONS') {
  if (!origin) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': methods,
    // Every header an MCP client sends: a browser drops the call if one is missing.
    'Access-Control-Allow-Headers':
      'Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Mcp-Method, Mcp-Name, Last-Event-ID',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

/**
 * Builds a JSON response with the given status and extra headers.
 *
 * @param {unknown} body
 * @param {number} [status]
 * @param {Record<string, string>} [headers]
 * @returns {Response}
 * @since 4.12.0
 */
export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

// TODO(terms): the NEPSE provider terms of use have not been reviewed. Until
// they are, the two NEPSE tools (search_nepse_companies, get_nepse_quote) are
// DISABLED by default and ship only after the provider terms check (PLAN §11
// decision 7). Flip to true (or set NEPSE_ENABLED) only after approval.
const NEPSE_ENABLED_DEFAULT = false;

/**
 * Returns whether the two NEPSE tools are enabled for the given Worker env.
 *
 * @param {{ NEPSE_ENABLED?: string }|undefined} env
 * @returns {boolean}
 * @since 4.12.0
 */
export function nepseEnabled(env) {
  const raw = env?.NEPSE_ENABLED;
  return raw === undefined ? NEPSE_ENABLED_DEFAULT : raw !== 'false';
}
