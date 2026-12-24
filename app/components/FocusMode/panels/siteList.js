/**
 * Which sites the Focus Mode tiles show: your bookmarks first, then the browser's
 * top sites to fill the rest, without a site twice or one you hid.
 *
 * Pure: no React, no storage.
 */
import { getDefaultName, getHostname } from '../../../utilities/favicon';

export const MAX_FOCUS_SITES = 8;

const hostOf = (url) => getHostname(url).replace(/^www\./, '');

/**
 * @param {Array<{url, title?, iconMode?}>} bookmarks
 * @param {Array<{url, title?}>} topSites
 * @param {string[]} hidden top-site urls the user hid
 * @returns {Array<{url, name, letter, kind: 'bookmark' | 'top', iconMode}>}
 */
export function focusSites(bookmarks, topSites, hidden = []) {
  const seen = new Set();
  const out = [];
  const add = (site, kind) => {
    if (out.length >= MAX_FOCUS_SITES || !site?.url) return;
    const host = hostOf(site.url);
    if (!host || seen.has(host)) return;
    seen.add(host);
    // A top site's page title is long ("GitHub: Let's build…"): its host reads better.
    const name = (kind === 'bookmark' && site.title?.trim()) || getDefaultName(site.url);
    out.push({ url: site.url, name, letter: name.charAt(0).toUpperCase(), kind, iconMode: site.iconMode || 'favicon' });
  };
  bookmarks.forEach((b) => add(b, 'bookmark'));
  const hide = new Set(hidden);
  topSites.filter((s) => !hide.has(s.url)).forEach((s) => add(s, 'top'));
  return out;
}
