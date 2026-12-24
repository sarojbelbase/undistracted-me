/**
 * Browser history in search: the pages you visited, matched as you type.
 *
 * Reading history needs the `history` permission. It is optional in the
 * manifest, so updating the extension asks nobody anything: the browser asks
 * once, when someone turns on "Browser history" in Settings, Focus Mode. Turning
 * it off gives the permission back. Nothing read here is stored or sent.
 *
 * The website and phones have no history API: every reader returns nothing.
 *
 * @since 5.4.0
 */

const HISTORY = { permissions: ['history'] };
const DAYS = 90;
const RAW_LIMIT = 30;

const perms = () => globalThis.chrome?.permissions ?? globalThis.browser?.permissions;
const historyApi = () => globalThis.chrome?.history ?? globalThis.browser?.history;

/** Whether the permission is granted now. */
export async function hasHistoryAccess() {
  try {
    return Boolean(await perms()?.contains?.(HISTORY));
  } catch {
    return false;
  }
}

/** Ask for the permission. Call from a click: browsers refuse it otherwise. */
export async function requestHistoryAccess() {
  try {
    return Boolean(await perms()?.request?.(HISTORY));
  } catch {
    return false;
  }
}

/** Give the permission back. */
export async function dropHistoryAccess() {
  try {
    await perms()?.remove?.(HISTORY);
  } catch { /* nothing to give back */ }
}

const isPage = (url) => /^https?:\/\//.test(url || '');

/**
 * Pages from the last 90 days whose title or address contains `text`, most
 * visited first, one per address.
 *
 * @param {string} text
 * @param {number} [max=4]
 * @returns {Promise<Array<{ url: string, title: string }>>}
 */
export async function searchBrowserHistory(text, max = 4) {
  const api = historyApi();
  const q = text?.trim();
  if (!api?.search || !q) return [];
  try {
    const items = await api.search({ text: q, maxResults: RAW_LIMIT, startTime: Date.now() - DAYS * 864e5 });
    const seen = new Set();
    return (items ?? [])
      .filter((item) => isPage(item.url) && !seen.has(item.url) && seen.add(item.url))
      .sort((a, b) => (b.visitCount ?? 0) - (a.visitCount ?? 0))
      .slice(0, max)
      .map((item) => ({ url: item.url, title: item.title || item.url }));
  } catch {
    return [];
  }
}
