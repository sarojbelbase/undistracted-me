/**
 * Chrome's worker cannot read a CSS selector (it has no DOMParser), so watches
 * on part of a page are checked by an open tab: on load, and when one is saved.
 * The checker is loaded only if there is such a watch.
 */
import { WATCHER_KEYS } from '../widgets/watcher/constants';

/** Check the due watches on part of a page, or the one with this id now. */
export async function checkPartWatches(id) {
  if (!globalThis.chrome?.runtime?.id) return;
  const key = WATCHER_KEYS.items;
  const items = (await chrome.storage.local.get(key))?.[key] ?? [];
  if (!items.some((w) => w.enabled && w.selector && (!id || w.id === id))) return;
  const { runWatcherChecks, checkWatchNow } = await import('./watcher.js');
  const { changed } = id ? await checkWatchNow(id) : await runWatcherChecks({ selectorOnly: true });
  if (changed.length) chrome.runtime.sendMessage({ type: 'WATCHER_CHANGED', changed })?.catch?.(() => {});
}
