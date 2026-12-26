/**
 * Each News card has its own feed set. One set sits at the top of the saved
 * `rss` entry and the others are kept beside it, in `others`. The page and the
 * worker both write the entry, so both keep the others.
 */

/** How many feed sets are kept beside the newest one. */
const KEPT_BESIDE = 3;

export const savedFor = (entry, feedsKey) => {
  const set = entry?.feedsKey === feedsKey ? entry : entry?.others?.[feedsKey];
  return Array.isArray(set?.data) && set.data.length > 0 ? set : null;
};

/** The other saved sets, newest first, to go beside the one being written. */
export const setsBeside = (entry, feedsKey) => {
  const sets = { ...entry?.others };
  if (entry?.feedsKey) sets[entry.feedsKey] = { data: entry.data, updatedAt: entry.updatedAt };
  delete sets[feedsKey];
  const newest = Object.entries(sets).sort(([, a], [, b]) => b.updatedAt - a.updatedAt);
  return Object.fromEntries(newest.slice(0, KEPT_BESIDE));
};
