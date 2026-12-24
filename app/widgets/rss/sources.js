/**
 * News Feed: which feeds are on. Ready-made ones and your own are one list now
 * (`sourceMode: "all"`). Settings saved before had one kind at a time, "presets"
 * or "custom" and still show what they showed until something is changed.
 */
import { DEFAULT_RSS_ACTIVE_IDS } from '../../constants/defaults.js';
import { PRESET_FEEDS } from './feeds';

export const MERGED = 'all';
/** A file can hold hundreds of feeds. The ones after this many start switched off. */
const ON_AT_IMPORT = 10;

/**
 * @param {object} settings the widget's settings
 * @returns {{ presets: string[], own: { label: string, url: string, active: boolean }[] }}
 */
export function readSources({ activeFeedIds, feedId, customFeeds, sourceMode }) {
  const feeds = (customFeeds ?? []).map((f) => ({ ...f, active: f.active !== false }));
  const mode = sourceMode ?? (feeds.length ? 'custom' : 'presets');
  const ids = Array.isArray(activeFeedIds) ? activeFeedIds : [];
  if (mode === MERGED) return { presets: ids, own: feeds };
  if (mode === 'custom') return { presets: [], own: feeds };
  const presets = ids.length ? ids : feedId ? [feedId] : [...DEFAULT_RSS_ACTIVE_IDS];
  return { presets, own: feeds.map((f) => ({ ...f, active: false })) };
}

/** The feeds to load, each address once. */
export function activeFeeds({ presets, own }) {
  const all = [...PRESET_FEEDS.filter((p) => presets.includes(p.id)), ...own.filter((f) => f.active)];
  return [...new Map(all.map(({ label, url }) => [url, { label, url }])).values()];
}

/** Your feeds with the new ones behind them and how many of those are new. */
export function addFeeds(own, found) {
  const known = new Set(own.map((f) => f.url));
  const fresh = found.filter((f) => f.valid !== false && !known.has(f.url) && known.add(f.url));
  return {
    own: [...own, ...fresh.map(({ label, url }, i) => ({ label, url, active: i < ON_AT_IMPORT }))],
    added: fresh.length,
    on: Math.min(fresh.length, ON_AT_IMPORT),
  };
}

/** Where the feed of a pasted link may be: the link itself, then where most sites keep it. */
export function feedAddresses(raw) {
  const typed = raw.trim();
  if (!typed || /\s/.test(typed)) return [];
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`);
    if (!/^https?:$/.test(url.protocol) || !/[^.]\.[^.]/.test(url.hostname)) return [];
    const base = url.href.replace(/\/$/, '');
    return /\.(xml|rss|atom|rdf)$|\/(feed|rss)$|[?&]feed=/i.test(base) ? [url.href] : [url.href, `${base}/feed`, `${base}/rss.xml`];
  } catch {
    return [];
  }
}
