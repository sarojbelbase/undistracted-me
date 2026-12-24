/**
 * URL sanitization for untrusted, user-authored strings.
 *
 * Routine `embedUrl`, `fetchJson`, `openTab` and `openTabGroup` actions carry
 * URLs that can arrive from cross-device sync, so they must be treated as
 * untrusted. This module reduces any string to a single, deterministic verdict:
 * a normalized `http:`/`https:` URL, or `null` when the input is unsafe.
 *
 * Pure and dependency-free: no DOM, no storage, no dayjs, so both the in-page
 * runtime (`app/profiles/routinesRuntime.js`) and the MV3 service worker
 * (`app/bg.js`) can import it without pulling anything else into their bundles.
 *
 * @since 4.12.0
 */

/**
 * Protocols that are never allowed, even though `new URL(...)` parses them
 * happily. `javascript:` and `data:` are the dangerous ones (script execution
 * via fetch/iframe/tab), but every non-http(s) scheme is rejected wholesale, so
 * the list is documentation more than enforcement: the real gate is the
 * protocol allow-list below.
 */
const BLOCKED_PROTOCOLS = new Set([
  'javascript:',
  'data:',
  'vbscript:',
  'file:',
  'chrome:',
  'chrome-extension:',
  'edge:',
  'about:',
  'blob:',
  'ftp:',
  'ftps:',
  'ws:',
  'wss:',
  'moz-extension:',
]);

/**
 * Matches a leading scheme (`http:`, `chrome:`, `data:`, `localhost:`, ...).
 * Used only in the parse-failure fallback: when the input already carries a
 * scheme it must not be re-prefixed (that would mangle `https://` into
 * `https://https//` instead of rejecting it).
 */
const HAS_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

/**
 * Reduce an untrusted value to a normalized `http:`/`https:` URL string, or
 * `null` when it is unsafe.
 *
 * Rules:
 *   - input must be a non-empty string (after trimming);
 *   - parse with `new URL(value)`; on failure, try once more with `https://`
 *     prepended (so `example.com` and `www.example.com` normalize); if still
 *     invalid, return `null`;
 *   - accept ONLY `http:` and `https:` protocols; reject `javascript:`,
 *     `data:`, `vbscript:`, `file:`, `chrome:`, `chrome-extension:`, `about:`,
 *     `blob:`, `ftp:` and every other non-http(s) scheme.
 *
 * The returned value is the reparsed `href` (lowercased scheme/host, trailing
 * slash normalized), never the raw input.
 *
 * @param {unknown} value An untrusted URL string.
 * @returns {string|null} A normalized http(s) URL, or `null` when unsafe.
 */
export function sanitizeUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    // A value that already carries a scheme (`https://`, `localhost:3000`, ...)
    // must not be re-prefixed into a mangled URL: reject it outright instead of
    // guessing. Only a genuinely scheme-less value (`example.com`,
    // `www.example.com`, `//example.com`) gets the `https://` fallback.
    if (HAS_SCHEME_RE.test(trimmed)) return null;
    try {
      parsed = new URL(`https://${trimmed}`);
    } catch {
      return null;
    }
  }

  // Explicit allow-list: only http(s). The `BLOCKED_PROTOCOLS` set is checked
  // first so the rejection reason is obvious even if a future `parsed.protocol`
  // ever normalized away one of these strings.
  const protocol = parsed.protocol;
  if (BLOCKED_PROTOCOLS.has(protocol)) return null;
  if (protocol !== 'http:' && protocol !== 'https:') return null;

  return parsed.href;
}

/**
 * Map `sanitizeUrl` over an array of untrusted strings, dropping every entry
 * that does not sanitize to a safe http(s) URL. Non-array input yields `[]`.
 *
 * @param {unknown} values An array of untrusted URL strings.
 * @returns {string[]} The safe, normalized URLs (bad entries dropped).
 */
export function sanitizeUrlList(values) {
  if (!Array.isArray(values)) return [];
  const out = [];
  for (const value of values) {
    const safe = sanitizeUrl(value);
    if (safe) out.push(safe);
  }
  return out;
}

const WEB_SCHEME_RE = /^https?:\/\//i;
const OWN_MACHINE_RE = /^(localhost|\d+(\.\d+){3})([:/]|$)/i;

/**
 * The link somebody types into a field: "github.com" and "https://github.com" are
 * the same one. '' while it is not a link yet, so a lone word is not taken for a site.
 *
 * @param {string} text
 * @returns {string} A normalized http(s) URL or ''.
 */
export function linkFrom(text) {
  const typed = text.trim();
  if (/\s/.test(typed)) return '';
  if (WEB_SCHEME_RE.test(typed)) return sanitizeUrl(typed) ?? '';
  // Your own machine has no certificate.
  if (OWN_MACHINE_RE.test(typed)) return sanitizeUrl(`http://${typed}`) ?? '';
  const link = sanitizeUrl(typed);
  return link && new URL(link).hostname.includes('.') ? link : '';
}
