/**
 * Best-effort, fixed-window rate limiter backed by Cloudflare's Cache API.
 *
 * Why not KV: this used to keep its counters in the `TRIES` KV namespace,
 * which meant one KV write on every rate-limited request. The Workers Free
 * plan allows 1,000 KV writes a day for the whole account, so normal
 * extension traffic used up the quota and every KV write (including the
 * visits counter) failed for the rest of the UTC day. Pages Functions can't
 * use the Workers Rate Limiting binding, so the counters now live in the
 * Cache API (`caches.default`), which has no daily write limit.
 *
 * The cache is per Cloudflare data center and has no atomic increment, so the
 * count is approximate under bursts and per location. That is acceptable for
 * abuse prevention: the goal is to stop a single client from hammering the
 * endpoint hundreds of times a minute, not to be a precise quota system. For
 * hard limits use Cloudflare's WAF rate-limiting rules (paid) or a Durable
 * Object.
 *
 * Keyed on `CF-Connecting-IP` (Cloudflare injects the real client IP) + the
 * request pathname, so each endpoint has its own bucket per IP.
 *
 * Fails open (returns null) when the Cache API is absent or errors, so the
 * limiter can never break legitimate traffic.
 */

import { corsHeaders } from './_config.js';

const DEFAULT_LIMIT = 120;
const WINDOW_MS = 60_000; // 1 minute

// Internal path the counters are stored under. It is only ever used as a
// Cache API key; nothing routes or serves it.
const COUNTER_PREFIX = '/__ratelimit/';

export async function rateLimit(env, request, { limit = DEFAULT_LIMIT, windowMs = WINDOW_MS } = {}) {
  const cache = globalThis.caches?.default;
  if (!cache) return null; // no Cache API (local dev, tests) → skip

  const ip = (request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '')
    .split(',')[0]
    .trim();
  if (!ip) return null; // can't identify the client → don't throttle

  const now = Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const url = new URL(request.url);
  const counterKey = `${url.origin}${COUNTER_PREFIX}${encodeURIComponent(ip)}${url.pathname}?w=${windowStart}`;

  try {
    const hit = await cache.match(counterKey);
    let count = 0;
    if (hit) {
      const parsed = parseInt(await hit.text(), 10);
      if (Number.isFinite(parsed)) count = parsed;
    }

    if (count >= limit) {
      return new Response(JSON.stringify({ error: 'Too Many Requests' }), {
        status: 429,
        headers: {
          ...corsHeaders(request),
          'Content-Type': 'application/json; charset=utf-8',
          'Retry-After': String(Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000))),
        },
      });
    }

    // Keep the counter only until its window ends.
    const ttl = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
    await cache.put(
      counterKey,
      new Response(String(count + 1), {
        headers: { 'Content-Type': 'text/plain', 'Cache-Control': `max-age=${ttl}` },
      }),
    );
    return null;
  } catch {
    return null; // Cache read/write failed → fail open
  }
}
