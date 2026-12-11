/**
 * Bookmark links: a bookmark widget holds one or more links.
 *
 * Storage stays backward compatible: the widget settings keep the original
 * `{ url, name, iconMode }` (always mirroring the FIRST link) and add
 * `links: [{ url, name, iconMode }]` once a second link exists. Anything that
 * only knows the single-link shape (the popup, older builds) keeps working.
 */

export const MAX_LINKS = 16;

const isSet = (url) => Boolean(url && url !== 'https://');

/** Links for a bookmark widget's settings, legacy single link included. */
export const getLinks = (settings = {}) => {
  if (Array.isArray(settings.links) && settings.links.length > 0) return settings.links;
  if (isSet(settings.url)) {
    return [{ url: settings.url, name: settings.name, iconMode: settings.iconMode || 'favicon' }];
  }
  return [];
};

/** Append a link; duplicate urls are ignored and the list is capped. */
export const addLink = (links, link) => {
  if (links.length >= MAX_LINKS || links.some((l) => l.url === link.url)) return links;
  return [...links, link];
};

export const removeLink = (links, url) => links.filter((l) => l.url !== url);

/** Replace the first link (the single-link edit form), keeping the others. */
export const updateFirstLink = (links, link) => [link, ...links.slice(1)];

/** The legacy fields mirroring the first link. */
export const legacyFields = (links) => ({
  url: links[0]?.url ?? '',
  name: links[0]?.name ?? '',
  iconMode: links[0]?.iconMode ?? 'favicon',
});
