/**
 * The "your sites" rows of a search: bookmarks, then top sites, then pages from
 * the browser's history that match what is typed. Shared by the Focus Mode
 * search bar and the command palette, so both list the same sites the same way.
 *
 * Pure: no React, no storage.
 */
import { getDefaultName, getHostname } from '../../../utilities/favicon';

const MAX = { bookmark: 3, top: 3, page: 4 };

const matches = (q, title, url) =>
  (title || '').toLowerCase().includes(q) || getHostname(url).toLowerCase().includes(q);

/**
 * @param {string} query
 * @param {{ bookmarks?: Array, topSites?: Array, pages?: Array }} sources
 * @returns {Array<{ url: string, title: string, pill: 'Bookmark' | 'Visit' | 'History', iconMode?: string }>}
 */
export function siteRowsFor(query, { bookmarks = [], topSites = [], pages = [] } = {}) {
  const q = query?.trim().toLowerCase();
  if (!q) return [];
  const seen = new Set();
  const rows = [];
  const take = (list, kind, pill, toRow) => {
    let n = 0;
    for (const item of list) {
      if (n >= MAX[kind]) break;
      if (!item?.url || seen.has(item.url) || !matches(q, item.title, item.url)) continue;
      seen.add(item.url);
      rows.push({ ...toRow(item), url: item.url, pill });
      n += 1;
    }
  };
  take(bookmarks, 'bookmark', 'Bookmark', (b) => ({ title: b.title?.trim() || getDefaultName(b.url), iconMode: b.iconMode }));
  take(topSites, 'top', 'Visit', (s) => ({ title: s.title?.trim() || getDefaultName(s.url) }));
  take(pages, 'page', 'History', (p) => ({ title: p.title || p.url }));
  return rows;
}
