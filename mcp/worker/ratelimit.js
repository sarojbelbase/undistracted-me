/**
 * Fixed-window rate limiting on the TRIES KV namespace.
 *
 * Self-contained copy of the api/_ratelimit.js pattern. The api/ boundary must
 * never be imported into a Worker, so this lives under mcp/worker and drops
 * the api corsHeaders import. Degrades to an in-memory fixed window when the
 * TRIES binding is missing or the KV read/write errors, so the endpoint stays
 * up and still throttled (per instance) instead of silently open.
 *
 * @since 4.12.0
 */

const DEFAULT_LIMIT = 120;
const DEFAULT_WINDOW_MS = 60_000;

// In-memory fixed-window fallback (per Worker instance), used when TRIES KV is
// missing or errors so a misconfigured or degraded deploy is not unthrottled.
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
 * Enforces a fixed-window per-IP-per-path limit. Returns a 429 Response when
 * the caller is over the limit, otherwise null.
 *
 * @param {{ TRIES?: KVNamespace }|undefined} env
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
  const path = new URL(request.url).pathname;
  const key = `rl:${ip}:${path}`;
  const now = Date.now();

  // Global (KV-backed) fixed window when the binding is present and healthy.
  if (env && env.TRIES) {
    try {
      const raw = await env.TRIES.get(key);
      let window = raw ? JSON.parse(raw) : null;
      if (!window || now - window.start >= windowMs) {
        window = { start: now, count: 0 };
      }
      window.count += 1;

      await env.TRIES.put(key, JSON.stringify(window), {
        expirationTtl: Math.max(60, Math.ceil(windowMs / 1000)),
      });

      if (window.count > limit) {
        return tooMany(window.start, windowMs, now);
      }
      return null;
    } catch {
      // KV error: fall through to the in-memory limiter below.
    }
  }

  // In-memory fallback: per-instance, less effective than the global KV
  // window, but keeps the endpoint throttled (and up) instead of open.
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
