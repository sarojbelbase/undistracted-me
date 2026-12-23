/**
 * The write fence: keeps a page that still shows the old profile from writing
 * into the new one.
 *
 * Every open page holds the profile it started with in memory. When another tab
 * switches, that memory is out of date, and a late save (a note, a timer, a
 * settings change) would land in the wrong profile. So each page remembers the
 * epoch it started in. Once the epoch moves, or while a switch is under way,
 * workspace writes from that page are dropped and the page reloads.
 *
 * It also tells the sync engine which keys changed, so nothing has to be polled.
 */
import { EPOCH_KEY, JOURNAL_KEY, isWorkspaceKey } from './keys';

const CHANNEL = 'um-profiles';
/** A switch takes well under this. Past it the tab that froze us is gone. */
const FREEZE_MS = 12_000;

const store = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

const original = {};
let chromeOriginal = null;
let installed = false;
let bootEpoch = null;
let frozen = false;
let thawTimer = null;
let channel = null;
const writeListeners = new Set();

/** localStorage past the fence, for the switch itself. `set` throws when full. */
export const rawLocal = {
  get: (key) => store()?.getItem(key) ?? null,
  set: (key, value) => {
    if (original.setItem) original.setItem.call(store(), key, value);
    else store()?.setItem(key, value);
  },
  remove: (key) => {
    if (original.removeItem) original.removeItem.call(store(), key);
    else store()?.removeItem(key);
  },
  keys: () => {
    const ls = store();
    return ls ? Array.from({ length: ls.length }, (_, i) => ls.key(i)) : [];
  },
};

/** chrome.storage.local past the fence, or null outside the extension. */
export function rawChrome() {
  const area = globalThis.chrome?.storage?.local;
  if (!area?.get) return null;
  return chromeOriginal?.area === area ? chromeOriginal : area;
}

/** True when this page shows a profile that is no longer in use. */
export const isStale = () =>
  installed && (frozen || (store()?.getItem(EPOCH_KEY) ?? null) !== bootEpoch);

const dropped = (key) => isStale() && isWorkspaceKey(key);

function fenceLocalStorage() {
  const proto = globalThis.Storage?.prototype;
  if (!proto) return;
  original.setItem = proto.setItem;
  original.removeItem = proto.removeItem;
  const guard = (name) =>
    function guarded(key, ...rest) {
      if (this !== store()) return original[name].call(this, key, ...rest);
      if (dropped(String(key))) return undefined;
      const result = original[name].call(this, key, ...rest);
      writeListeners.forEach((listener) => listener(String(key)));
      return result;
    };
  proto.setItem = guard('setItem');
  proto.removeItem = guard('removeItem');
}

function fenceChromeStorage() {
  const area = globalThis.chrome?.storage?.local;
  if (!area?.set || !area.remove) return;
  const get = area.get.bind(area);
  const set = area.set.bind(area);
  const remove = area.remove.bind(area);
  chromeOriginal = { area, get, set, remove };
  const done = (callback) => (typeof callback === 'function' ? callback() : Promise.resolve());
  try {
    area.set = (values, callback) => {
      if (!isStale()) return callback ? set(values, callback) : set(values);
      const kept = Object.fromEntries(Object.entries(values).filter(([key]) => !isWorkspaceKey(key)));
      if (!Object.keys(kept).length) return done(callback);
      return callback ? set(kept, callback) : set(kept);
    };
    area.remove = (keys, callback) => {
      if (!isStale()) return callback ? remove(keys, callback) : remove(keys);
      const kept = [keys].flat().filter((key) => !isWorkspaceKey(key));
      if (!kept.length) return done(callback);
      return callback ? remove(kept, callback) : remove(kept);
    };
  } catch {
    // Read-only in this browser: the localStorage fence and the reload remain.
    chromeOriginal = null;
  }
}

/** Stop this page's workspace writes until `thaw` or a reload. */
export function freeze() {
  frozen = true;
  clearTimeout(thawTimer);
  thawTimer = setTimeout(thaw, FREEZE_MS);
}

export function thaw() {
  clearTimeout(thawTimer);
  if (store()?.getItem(JOURNAL_KEY)) {
    // The switch never finished: starting over runs the recovery.
    reload();
    return;
  }
  frozen = false;
}

let reloading = false;
export function reload() {
  if (reloading) return;
  reloading = true;
  globalThis.location?.reload();
}

/** Tell the other open pages. `freeze` before a switch, `thaw` if it failed. */
export const tellPages = (message) => channel?.postMessage(message);

/** Called with each localStorage key this page writes. */
export function onLocalWrite(listener) {
  writeListeners.add(listener);
  return () => writeListeners.delete(listener);
}

/** Run once per page, before anything reads or writes storage. */
export function installFence() {
  if (installed || !store()) return;
  bootEpoch = store().getItem(EPOCH_KEY) ?? null;
  installed = true;
  fenceLocalStorage();
  fenceChromeStorage();

  globalThis.addEventListener?.('storage', (e) => {
    if (e.key === EPOCH_KEY && e.newValue !== bootEpoch) reload();
  });
  // A page brought back from the back/forward cache missed those events.
  globalThis.addEventListener?.('pageshow', (e) => {
    if (e.persisted && store().getItem(EPOCH_KEY) !== bootEpoch) reload();
  });
  if (typeof BroadcastChannel === 'function') {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = ({ data }) => {
      if (data === 'freeze') {
        // Save what is still being typed while it can be saved.
        globalThis.dispatchEvent(new Event('um:flush'));
        freeze();
      } else if (data === 'thaw') thaw();
    };
  }
}
