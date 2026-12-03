/**
 * Notch top-sites filtering.
 *
 * Pure helpers that turn the raw `chrome.topSites.get()` list into the small,
 * non-distracting set the notch shows on hover. Everything here is a pure
 * function of its arguments (no `chrome.*`, no `localStorage`), so it can be
 * unit-tested directly. The service worker (`app/bg.js`) resolves which hosts
 * are blocked (via `app/profiles/blocking.js` `getBlockSource`) and passes the
 * result in as `blockedHosts`, keeping this module free of blocking logic.
 *
 * Site rules (see `.docs/5.1.0.md` 4.6):
 *   1. keep only http and https
 *   2. drop the current tab's host
 *   3. drop duplicates by host (strip `www.`)
 *   4. drop any host the active profile blocks, the global blocklist blocks
 *      or a daily limit has already hit
 *   5. take the first 4
 *
 * @since 5.1.0
 */

import { extractDomain } from './siteBlocker';

/** True when a URL uses http or https. */
const isHttpUrl = (url) => typeof url === 'string' && /^https?:\/\//i.test(url);

/**
 * Filter raw top sites down to the notch's short list.
 *
 * @param {Array<{url: string, title: string}>} rawSites The raw
 *   `chrome.topSites.get()` list.
 * @param {{ currentHost?: string, blockedHosts?: Set<string> }} [options]
 *   `currentHost` is the current tab's host (a URL or a bare host, normalized
 *   internally). `blockedHosts` is a set of normalized hosts to drop because
 *   the active profile, the global blocklist or a daily limit blocks them.
 * @returns {Array<{url: string, title: string, host: string}>} Up to 4 sites,
 *   each with its normalized `host`.
 */
export function filterNotchSites(rawSites, options = {}) {
  if (!Array.isArray(rawSites)) return [];

  const currentHost = extractDomain(options.currentHost || '');
  const blockedHosts =
    options.blockedHosts instanceof Set ? options.blockedHosts : new Set();

  const seen = new Set();
  const out = [];

  for (const site of rawSites) {
    if (!site || typeof site.url !== 'string') continue;
    if (!isHttpUrl(site.url)) continue;

    const host = extractDomain(site.url);
    if (!host) continue;
    if (host === currentHost) continue;
    if (seen.has(host)) continue;
    if (blockedHosts.has(host)) continue;

    seen.add(host);
    out.push({ url: site.url, title: site.title, host });
    if (out.length === 4) break;
  }

  return out;
}
