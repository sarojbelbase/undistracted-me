/**
 * Async storage for what must not live in localStorage in the extension
 * (accounts, parked workspaces, the sync record). The web build has only
 * localStorage, so it is used there.
 */
import { rawLocal, rawChrome } from './fence';

const parse = (raw) => {
  try {
    return raw == null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
};

/** @returns {Promise<Object>} the keys that exist */
export async function kvGet(keys) {
  const list = Array.isArray(keys) ? keys : [keys];
  const chromeArea = rawChrome();
  if (chromeArea) return (await chromeArea.get(list)) ?? {};
  const out = {};
  for (const key of list) {
    const value = parse(rawLocal.get(key));
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/** Rejects when the browser refuses (out of space): callers rely on it. */
export async function kvSet(values) {
  const chromeArea = rawChrome();
  if (chromeArea) {
    await chromeArea.set(values);
    return;
  }
  for (const [key, value] of Object.entries(values)) rawLocal.set(key, JSON.stringify(value));
}

export async function kvRemove(keys) {
  const list = Array.isArray(keys) ? keys : [keys];
  if (!list.length) return;
  const chromeArea = rawChrome();
  if (chromeArea) await chromeArea.remove(list);
  else list.forEach((key) => rawLocal.remove(key));
}
