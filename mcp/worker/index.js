/**
 * Cloudflare Worker entry point for the Undistracted Me remote MCP server.
 *
 * Enforces, in order: CORS preflight, Origin policy (no-Origin allowed,
 * present-Origin must be allowlisted), /health, body size limit (413), and
 * per-IP rate limiting (429), then delegates the request to a fresh stateless
 * MCP server.
 *
 * Mounted at mcp.undistracted.me/mcp (see wrangler.toml). No tool arguments
 * are ever logged; per-tool call counts can be derived from the rate-limit
 * window on the request path if needed.
 *
 * @since 4.12.0
 */
import { createHandler } from './server.js';
import { rateLimit } from './ratelimit.js';
import {
  SERVER_NAME,
  SERVER_VERSION,
  MAX_BODY_BYTES,
  isAllowedOrigin,
  corsHeaders,
  json,
} from './config.js';

/**
 * Read the request body, enforcing `maxBytes` as a streaming byte count.
 * Returns a `Uint8Array`, or null when the body exceeds the cap. Handles
 * chunked transfer encoding (no Content-Length header).
 */
async function readCappedBody(request, maxBytes) {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return all;
}

export default {
  /**
   * @param {Request} request
   * @param {{ RATE_LIMITER?: RateLimit, NEPSE_ENABLED?: string }} env
   * @param {ExecutionContext} ctx
   * @returns {Promise<Response>}
   */
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const method = request.method;
    const origin = request.headers.get('Origin');

    // CORS preflight: respond to any OPTIONS with the allowlisted headers.
    if (method === 'OPTIONS') {
      if (origin && !isAllowedOrigin(origin)) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    // Origin policy: no Origin is allowed (native MCP clients); a present
    // Origin must be on the allowlist.
    const cors = corsHeaders(origin);
    if (origin && !isAllowedOrigin(origin)) {
      return json({ error: 'Forbidden' }, 403, cors);
    }

    // Liveness probe.
    if (url.pathname === '/health') {
      return json(
        { status: 'ok', service: SERVER_NAME, version: SERVER_VERSION },
        200,
        cors,
      );
    }

    // Body size limit: guard both the declared Content-Length and the actual
    // bytes read, so a chunked body (which carries no Content-Length) cannot
    // bypass the cap.
    const contentLength = Number(request.headers.get('Content-Length') || '0');
    if (contentLength > MAX_BODY_BYTES) {
      return json({ error: 'Payload Too Large' }, 413, cors);
    }
    if (method !== 'GET' && method !== 'HEAD') {
      const body = await readCappedBody(request, MAX_BODY_BYTES);
      if (body === null) {
        return json({ error: 'Payload Too Large' }, 413, cors);
      }
      request = new Request(request, { body });
    }

    // Per-IP rate limit (120/min). Fails open.
    const limited = await rateLimit(env, request);
    if (limited) {
      const headers = new Headers(limited.headers);
      for (const [key, value] of Object.entries(cors)) headers.set(key, value);
      return new Response(limited.body, {
        status: limited.status,
        statusText: limited.statusText,
        headers,
      });
    }

    // Delegate to a fresh stateless MCP server for this request.
    const handler = createHandler({ env });
    const response = await handler.fetch(request);

    if (origin) {
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(cors)) headers.set(key, value);
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }
    return response;
  },
};
