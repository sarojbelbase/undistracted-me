/**
 * Per-IP rate limiting on Cloudflare's Rate Limiting binding. The path is not
 * part of the key: the Worker answers MCP on any path, so a caller could get a
 * fresh allowance by changing it.
 *
 * Uses the `RATE_LIMITER` binding (see wrangler.toml) instead of the TRIES KV
 * namespace. The KV version wrote to KV on every request, and the Workers Free
 * plan only allows 1,000 KV writes a day, so ordinary MCP traffic used up the
 * account's daily KV write quota. The binding keeps its counters in
 * Cloudflare's rate limiting infrastructure and makes no KV writes.
 *
 * Counts are approximate and per Cloudflare location, which is fine for abuse
 * prevention. Degrades to an in-memory fixed window when the binding is
 * missing (local dev, tests) or errors, so the endpoint stays up and still
 * throttled (per instance) instead of silently open.
 *
 * @since 4.12.0
 */

const DEFAULT_LIMIT = 120;
const DEFAULT_WINDOW_MS = 60_000;

// In-memory fixed-window fallback (per Worker instance), used when the
// RATE_LIMITER binding is missing or errors so a misconfigured or degraded
// deploy is not unthrottled.
const memoryWindows = new Map();

/**
 * Best-effort client IP from the Cloudflare and proxy headers.
 *
 * @param {Request} request
 * @returns {string}
 * @since 4.12.0
 */
function clientIp(request) {
  const connecting = request.headers.get('cf-connecting-ip');
  const forwarded = request.headers.get('x-forwarded-for');
  const source = connecting || forwarded || '';
  return source.split(',')[0].trim() || 'unknown';
}

/**
 * Enforces a per-IP limit. Returns a 429 Response when the caller is
 * over the limit, otherwise null.
 *
 * The binding's limit and period are set in wrangler.toml (120 per 60s), so
 * `limit` and `windowMs` only apply to the in-memory fallback.
 *
 * @param {{ RATE_LIMITER?: RateLimit }|undefined} env
 * @param {Request} request
 * @param {{ limit?: number, windowMs?: number }} [options]
 * @returns {Promise<Response|null>}
 * @since 4.12.0
 */
export async function rateLimit(
  env,
  request,
  { limit = DEFAULT_LIMIT, windowMs = DEFAULT_WINDOW_MS } = {},
) {
  const ip = clientIp(request);
  const key = `rl:${ip}`;
  const now = Date.now();

  // Global (Cloudflare-managed) limit when the binding is present and healthy.
  if (env && env.RATE_LIMITER) {
    try {
      const { success } = await env.RATE_LIMITER.limit({ key });
      if (!success) {
        return tooMany(now, windowMs, now);
      }
      return null;
    } catch {
      // Binding error: fall through to the in-memory limiter below.
    }
  }

  // In-memory fallback: per-instance, less effective than the binding, but
  // keeps the endpoint throttled (and up) instead of open.
  const existing = memoryWindows.get(key);
  const window =
    existing && now - existing.start < windowMs ? existing : { start: now, count: 0 };
  window.count += 1;
  memoryWindows.set(key, window);

  if (window.count > limit) {
    return tooMany(window.start, windowMs, now);
  }
  return null;
}

/** Build the 429 response for an over-limit request. */
function tooMany(start, windowMs, now) {
  const retryAfter = Math.max(1, Math.ceil((start + windowMs - now) / 1000));
  return new Response(JSON.stringify({ error: 'Too Many Requests' }), {
    status: 429,
    headers: {
      'Content-Type': 'application/json',
      'Retry-After': String(retryAfter),
    },
  });
}
