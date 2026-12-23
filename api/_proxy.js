/**
 * Shared GET forward-proxy factory for third-party APIs.
 *
 * Wraps an upstream base URL so the extension / web app only ever talk to
 * api.undistracted.me: the real provider (Open-Meteo, Nominatim, icanhazdadjoke…)
 * lives server-side and is never referenced by client code. The incoming query
 * string is forwarded as it is (coordinates aside, below), so each endpoint is a
 * one-liner and the client keeps its existing URLSearchParams unchanged.
 *
 * Applies the same origin allow-list + rate-limiting as the rest of the API,
 * and passes through the upstream status/body/Content-Type. A good answer is
 * kept at the edge for the `s-maxage` of `cacheControl`. Coordinates are cut to
 * about a kilometre, so that neighbours share it.
 */

import { assertStrictOrigin, corsHeaders } from './_config.js';
import { answer, edgeCached } from './_cache.js';
import { rateLimit } from './_ratelimit.js';

/** The query as forwarded and cached. */
function coarseQuery(url) {
  const { searchParams, search } = new URL(url);
  let changed = false;
  for (const name of ['latitude', 'longitude', 'lat', 'lon']) {
    const value = searchParams.get(name);
    if (value === null || value.trim() === '' || !Number.isFinite(Number(value))) continue;
    searchParams.set(name, Number(value).toFixed(2));
    changed = true;
  }
  return changed ? `?${searchParams}` : search;
}

export function makeProxy(upstreamBase, {
  headers = {},
  cacheControl = 's-maxage=300, stale-while-revalidate=60',
} = {}) {
  const ttl = Number(/s-maxage=(\d+)/.exec(cacheControl)?.[1] ?? 300);

  return async function onRequest(context) {
    const { request, env } = context;

    if (request.method === 'OPTIONS') {
      const rejected = assertStrictOrigin(request);
      if (rejected) return rejected;
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    const rejected = assertStrictOrigin(request);
    if (rejected) return rejected;
    const limited = await rateLimit(env, request);
    if (limited) return limited;

    if (request.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(request) },
      });
    }

    const qs = coarseQuery(request.url);
    try {
      const res = await edgeCached(context, `${upstreamBase}${qs}`, ttl, () =>
        fetch(`${upstreamBase}${qs}`, {
          headers: {
            'User-Agent': 'UndistractedMe/4.0 (https://undistracted.me)',
            ...headers,
          },
        }));
      return answer(request, res, cacheControl);
    } catch (err) {
      return new Response(JSON.stringify({ error: 'Upstream error' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(request) },
      });
    }
  };
}
