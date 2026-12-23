/**
 * Edge caching for upstream answers (`caches.default`, like the MCP worker).
 *
 * The stored copy has only the body, the type and a lifetime: never a CORS
 * header, because every Firefox install has its own origin. `answer` adds the
 * caller's headers after the read. Where there is no cache (tests, preview
 * URLs) every call simply goes upstream.
 */

import { corsHeaders } from './_config.js';

/**
 * @param {object} context the Pages Function context
 * @param {string} key what was asked, without anything about who asked
 * @param {number} ttlSeconds
 * @param {() => Promise<Response>} load only a 200 is kept, and not one with an
 *   `X-Cache-Skip` header (an upstream that reports failure inside a 200)
 * @returns {Promise<Response>}
 */
export async function edgeCached(context, key, ttlSeconds, load) {
  const cache = globalThis.caches?.default;
  const cacheUrl = `https://api-cache.local/?k=${encodeURIComponent(key)}`;
  if (cache) {
    const hit = await cache.match(cacheUrl).catch(() => null);
    if (hit) return hit;
  }

  const res = await load();
  if (cache && res.status === 200 && !res.headers.has('X-Cache-Skip')) {
    const copy = new Response(res.clone().body, {
      headers: {
        'Content-Type': res.headers.get('Content-Type') || 'application/json; charset=utf-8',
        'Cache-Control': `max-age=${ttlSeconds}`,
      },
    });
    const stored = cache.put(cacheUrl, copy).catch(() => {});
    if (context.waitUntil) context.waitUntil(stored);
    else await stored;
  }
  return res;
}

/** The response for this caller. `cacheControl` goes with a good answer only. */
export function answer(request, res, cacheControl) {
  return new Response(res.body, {
    status: res.status,
    headers: {
      'Content-Type': res.headers.get('Content-Type') || 'application/json; charset=utf-8',
      ...(res.ok && !res.headers.has('X-Cache-Skip') ? { 'Cache-Control': cacheControl } : {}),
      ...corsHeaders(request),
    },
  });
}
