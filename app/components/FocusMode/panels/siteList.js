/**
 * Which sites the Focus Mode tiles show: your bookmarks first, then the browser's
 * top sites to fill the rest, without a bookmarked address twice, a top site's
 * host twice or a top site you hid.
 *
 * Pure: no React, no storage.
 */
import { getDefaultName, getHostname } from '../../../utilities/favicon';

export const MAX_FOCUS_SITES = 8;

const hostOf = (url) => getHostname(url).replace(/^www\./, '');

/**
 * The key two addresses share when they are the same site: no scheme and no
 * trailing slash, so https://github.com, https://github.com/ and
 * http://github.com are one. The path keeps its case and stays whole, so
 * github.com/a and github.com/b are two sites.
 */
export const siteKey = (url) => url.replace(/^[a-z]+:\/\//i, '').replace(/\/+$/, '');

/**
 * @param {Array<{url, title?, iconMode?}>} bookmarks
 * @param {Array<{url, title?}>} topSites
 * @param {string[]} hidden top-site urls the user hid
 * @param {number} [max] how many tiles there is room for
 * @returns {Array<{url, name, letter, kind: 'bookmark' | 'top', iconMode}>}
 */
export function focusSites(bookmarks, topSites, hidden = [], max = MAX_FOCUS_SITES) {
  const keys = new Set();
  const hosts = new Set();
  const out = [];
  const add = (site, kind) => {
    if (out.length >= max || !site?.url) return;
    const host = hostOf(site.url);
    const key = siteKey(site.url);
    if (!host || keys.has(key) || (kind === 'top' && hosts.has(host))) return;
    keys.add(key);
    hosts.add(host);
    // A top site's page title is long ("GitHub: Let's build…"): its host reads better.
    const name = (kind === 'bookmark' && site.title?.trim()) || getDefaultName(site.url);
    out.push({ url: site.url, name, letter: name.charAt(0).toUpperCase(), kind, iconMode: site.iconMode || 'favicon' });
  };
  bookmarks.forEach((b) => add(b, 'bookmark'));
  const hide = new Set(hidden);
  topSites.filter((s) => !hide.has(s.url)).forEach((s) => add(s, 'top'));
  return out;
}
