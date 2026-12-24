/**
 * Telemetry environment gate: keeps local and test builds out of PostHog.
 *
 * Events are sent only from a production build running on a real host:
 *   - `vite dev` (import.meta.env.DEV) never sends,
 *   - a build served from a dev host (localhost, 127.0.0.1, *.localhost,
 *     *.test, *.local, LAN IPs, Cloudflare *.pages.dev previews) never sends,
 *   - an unpacked / temporary extension (installType "development") never
 *     sends. The manifest pins the store `key`, so an unpacked build shares
 *     the store extension id and cannot be told apart by host alone.
 *
 * Set VITE_TELEMETRY_IN_DEV=true to send from dev anyway (testing events).
 * Pure of PostHog: safe to import from the service worker.
 */

const DEV_HOST =
  /^(?:localhost|0\.0\.0\.0|\[?::1\]?|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$|\.(?:localhost|test|local|pages\.dev)$/i;

/** True for a hostname that only a local or preview build runs on. */
export function isDevHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
  return host !== '' && DEV_HOST.test(host);
}

const ext = () => (typeof chrome !== 'undefined' && chrome?.runtime?.id ? chrome : null);

/**
 * True when this extension was loaded unpacked (Chromium) or as a temporary
 * add-on (Firefox). `management.getSelf` needs no permission. Any error or a
 * slow answer resolves to false: a real install keeps sending.
 */
export async function isDevInstall(api = ext(), timeoutMs = 1000) {
  const getSelf = api?.management?.getSelf;
  if (typeof getSelf !== 'function') return false;
  try {
    const info = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), timeoutMs);
      const done = (v) => { clearTimeout(timer); resolve(v || null); };
      const r = getSelf.call(api.management, done);
      if (r && typeof r.then === 'function') r.then(done, () => done(null));
    });
    return info?.installType === 'development';
  } catch {
    return false;
  }
}

/**
 * Should this runtime send telemetry? Inputs are injectable for tests.
 * @param {{ dev?: boolean, inDev?: boolean, hostname?: string, api?: object }} [o]
 */
export async function isTelemetryEnvironment({
  dev = !!import.meta.env.DEV,
  inDev = import.meta.env.VITE_TELEMETRY_IN_DEV === 'true',
  hostname = globalThis.location?.hostname,
  api = ext(),
} = {}) {
  if (inDev) return true;
  if (dev) return false;
  if (isDevHost(hostname)) return false;
  if (await isDevInstall(api)) return false;
  return true;
}
