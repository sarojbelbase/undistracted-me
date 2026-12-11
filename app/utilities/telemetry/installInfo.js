/**
 * Install identity helpers (id + date), shared by the service worker and the
 * page. No PostHog import: the SW must stay free of the SDK.
 *
 * Extension: canonical home is chrome.storage.local. Web app: localStorage.
 */

import { STORAGE_KEYS } from '../../constants/storageKeys';

export const newInstallId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const chromeLocal = () =>
  typeof chrome !== 'undefined' && chrome?.storage?.local ? chrome.storage.local : null;

const lsGet = (k) => {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null; } catch { return null; }
};
const lsSet = (k, v) => {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(k, v); } catch { /* ignore */ }
};

// Calls are chained so two callers in the same context (the SW's startup
// refresh and onInstalled fire together on a fresh install) can never both
// see an empty store and mint two different ids.
let queue = Promise.resolve();

/**
 * Ensure `um_install_id` and `um_install_date` exist in chrome.storage.local.
 * `seedId` is a pre-existing id (page localStorage) to migrate instead of
 * minting. For existing installs with no date, stamps now and flags it
 * estimated. Returns { id, date, estimated }.
 */
export function ensureInstallInfo(opts = {}) {
  const run = queue.then(() => ensureInstallInfoNow(opts));
  queue = run.catch(() => {});
  return run;
}

async function ensureInstallInfoNow({ seedId = null, fresh = false } = {}) {
  const store = chromeLocal();
  if (!store) return { id: null, date: null, estimated: false };
  const got = await store.get([
    STORAGE_KEYS.INSTALL_ID,
    STORAGE_KEYS.INSTALL_DATE,
    STORAGE_KEYS.INSTALL_DATE_ESTIMATED,
  ]);
  const patch = {};
  let id = got[STORAGE_KEYS.INSTALL_ID];
  if (!id) {
    id = seedId || newInstallId();
    patch[STORAGE_KEYS.INSTALL_ID] = id;
  }
  let date = got[STORAGE_KEYS.INSTALL_DATE];
  let estimated = !!got[STORAGE_KEYS.INSTALL_DATE_ESTIMATED];
  if (!date) {
    date = Date.now();
    patch[STORAGE_KEYS.INSTALL_DATE] = date;
    if (!fresh) {
      estimated = true;
      patch[STORAGE_KEYS.INSTALL_DATE_ESTIMATED] = true;
    }
  } else if (fresh && estimated) {
    // The startup refresh stamped the date a moment before onInstalled
    // reported a real install: the date is exact, not estimated.
    estimated = false;
    patch[STORAGE_KEYS.INSTALL_DATE_ESTIMATED] = false;
  }
  if (Object.keys(patch).length) await store.set(patch);
  return { id, date, estimated };
}

/**
 * Web app only: the landing appends `ph_did` (the visitor's PostHog anonymous
 * id on undistracted.me) to links into the app. Adopting it as this browser's
 * id makes the landing visit and the app session one person in PostHog. The
 * param is stripped from the address bar either way.
 */
const LANDING_ID = /^[A-Za-z0-9-]{8,64}$/;
export function takeLandingId(loc = globalThis.location, hist = globalThis.history) {
  try {
    if (!loc?.search) return null;
    const params = new URLSearchParams(loc.search);
    const did = params.get('ph_did');
    if (did === null) return null;
    params.delete('ph_did');
    const q = params.toString();
    hist?.replaceState?.(hist.state, '', loc.pathname + (q ? `?${q}` : '') + (loc.hash || ''));
    return LANDING_ID.test(did) ? did : null;
  } catch {
    return null;
  }
}

/**
 * Page-side install id. Extension: chrome.storage.local first, migrating a
 * legacy localStorage id into it, else create and write both. Web: localStorage.
 * Resolves null if nothing is writable.
 */
export async function getInstallId() {
  try {
    const store = chromeLocal();
    if (!store) {
      const fromLanding = takeLandingId();
      const stored = lsGet(STORAGE_KEYS.INSTALL_ID);
      if (stored) return stored;
      const id = fromLanding || newInstallId();
      lsSet(STORAGE_KEYS.INSTALL_ID, id);
      return id;
    }
    const legacy = lsGet(STORAGE_KEYS.INSTALL_ID);
    const { id } = await ensureInstallInfo({ seedId: legacy });
    if (id && legacy !== id) lsSet(STORAGE_KEYS.INSTALL_ID, id);
    return id;
  } catch {
    return null;
  }
}

/** Install date (epoch ms) from chrome.storage.local, or null. */
export async function getInstallDate() {
  try {
    const store = chromeLocal();
    if (!store) {
      const v = Number(lsGet(STORAGE_KEYS.INSTALL_DATE));
      return v || null;
    }
    const got = await store.get(STORAGE_KEYS.INSTALL_DATE);
    return got[STORAGE_KEYS.INSTALL_DATE] || null;
  } catch {
    return null;
  }
}
