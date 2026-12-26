/**
 * Local MCP handlers for the "pocket" tool group.
 *
 * Runs in the service worker (`app/bg.js` context). `pocketStore` is the
 * single access point for Pocket state and is SW-safe (it hydrates from
 * `chrome.storage.local`). `search_pocket` is UNTRUSTED: the bridge already
 * wraps its result, but we never return raw item `text` bodies here.
 *
 * @since 4.13.0
 */

import {
  getSnapshot,
  whenHydrated,
  addItem,
  flush,
  getPrefs,
} from '../../widgets/pocket/pocketStore';
import { classifyKind, cleanText, cleanUrl, hostFromUrl } from '../../widgets/pocket/utils';

/** Live (non-deleted) folders as `{id, name, count}`, order preserved. */
export function mapPocketFoldersForMcp(folders, items = []) {
  if (!Array.isArray(folders)) return [];
  const live = (Array.isArray(items) ? items : []).filter((i) => i && !i.deletedAt);
  return folders
    .filter((f) => f && !f.deletedAt)
    .map((f) => ({ id: f.id, name: f.name, count: live.filter((i) => i.folderIds?.includes(f.id)).length }));
}

/** A Pocket item as a plain, body-free MCP result (omits `text`). */
export function mapPocketItemForMcp(item) {
  if (!item) return null;
  const url = item.sourceUrl || (item.kind === 'link' ? item.text || '' : '');
  return {
    id: item.id,
    title: item.title || '',
    url,
    folderIds: Array.isArray(item.folderIds) ? item.folderIds : [],
    addedAt: item.createdAt ?? null,
  };
}

/** Case-insensitive title + URL search over live items, mapped and capped. */
export function searchPocketItems(items, query, limit) {
  if (!Array.isArray(items)) return [];
  const q = (query ?? '').trim().toLowerCase();
  const matches = items.filter((it) => {
    if (!it || it.deletedAt) return false;
    if (!q) return true;
    const haystack = [it.title, it.sourceUrl, it.host, it.kind === 'link' ? it.text : '']
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
  const capped = typeof limit === 'number' && limit >= 0 ? matches.slice(0, limit) : matches;
  return capped.map(mapPocketItemForMcp);
}

/** Resolve a folder name to its id, or null when not found. */
export function resolveFolderId(folders, name) {
  const n = (name ?? '').trim().toLowerCase();
  if (!n) return null;
  const found = (Array.isArray(folders) ? folders : []).find(
    (f) => f && !f.deletedAt && (f.name ?? '').trim().toLowerCase() === n,
  );
  return found ? found.id : null;
}

/**
 * `list_pocket_folders`: live folders as `{id, name, count}`.
 * @since 4.13.0
 */
export async function listPocketFolders() {
  await whenHydrated();
  const { folders, items } = getSnapshot();
  return mapPocketFoldersForMcp(folders, items);
}

/**
 * `search_pocket`: title/URL match, capped.
 * @since 4.13.0
 */
export async function searchPocket(args = {}) {
  const query = args?.query;
  if (typeof query !== 'string') throw new Error('A search query is required.');
  await whenHydrated();
  const limit = Number.isFinite(args?.limit) ? args.limit : 20;
  return searchPocketItems(getSnapshot().items, query, limit);
}

/**
 * `save_to_pocket`: save `text`, optionally into a folder by name.
 * @since 4.13.0
 */
export async function saveToPocket(args = {}) {
  const text = args?.text;
  if (typeof text !== 'string') throw new Error('Text to save is required.');
  await whenHydrated();

  const cleaned = cleanText(text);
  if (!cleaned.text) throw new Error('Nothing to save.');

  const prefs = getPrefs();
  const kind = classifyKind(cleaned.text, {});
  let saveText = cleaned.text;
  if (kind === 'link' && prefs.cleanLinks !== false) {
    saveText = cleanUrl(cleaned.text);
  }

  const snapshot = getSnapshot();
  const folderName = args?.folder;
  let folderIds = [];
  if (typeof folderName === 'string' && folderName.trim()) {
    const folderId = resolveFolderId(snapshot.folders, folderName);
    if (!folderId) throw new Error(`Unknown folder: ${folderName}`);
    folderIds = [folderId];
  } else if (prefs.defaultFolderId) {
    folderIds = [prefs.defaultFolderId];
  }

  const t = Date.now();
  const item = {
    id: crypto.randomUUID(),
    kind,
    text: saveText,
    title: '',
    host: kind === 'link' ? hostFromUrl(saveText) : '',
    sourceUrl: '',
    favicon: '',
    folderIds,
    createdAt: t,
    updatedAt: t,
    deletedAt: null,
  };

  const res = addItem(item, { skipDuplicates: prefs.skipDuplicates !== false });
  await flush();

  return {
    id: res.item.id,
    title: res.item.title || '',
    url: res.item.sourceUrl || (res.item.kind === 'link' ? res.item.text || '' : ''),
    status: res.status,
  };
}
