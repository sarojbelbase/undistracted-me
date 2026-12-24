/** Live storage, as the sync round sees it: read a snapshot, write changes. */
import { isStale, rawLocal } from '../profiles/fence';
import { kvGet, kvSet } from '../profiles/kv';
import { activeOf, readRegistry, writeRegistry } from '../profiles/registry';
import { sendToServiceWorker } from '../utilities/chrome';
import { writeNotchBookmarks } from '../utilities/notchMirrors';
import { CL_KEYS, isSyncedKey } from './map';
import { LEGACY_META_KEY } from './legacy';
import { SyncError } from './drive';

const RECORD_KEY = 'um_sync_record';
const POINTS_KEY = 'um_sync_points';
const MAX_POINTS = 5;

/** A page that shows another profile than the one in use must touch nothing. */
export function assertCurrent() {
  if (isStale()) throw new SyncError('stale');
}

const lookOf = ({ name, color, icon }) => ({ name, color, icon });

/** Extension storage first, localStorage last: nothing waits after that read. */
export async function readLive() {
  const cl = await kvGet(CL_KEYS);
  const registry = await readRegistry();
  assertCurrent();
  const ls = {};
  for (const key of rawLocal.keys()) {
    if (isSyncedKey(key) || key === LEGACY_META_KEY) ls[key] = rawLocal.get(key);
  }
  const active = activeOf(registry);
  return { ls, cl, profile: lookOf(active), guessed: active.guessed };
}

/** Set while this tab writes, so its own writes do not start another round. */
let writing = false;
export const isWriting = () => writing;

const list = (text) => {
  try {
    const value = JSON.parse(text);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

/** Copies that other parts of the extension read. */
const AFTER = {
  widget_events: (text) => sendToServiceWorker({ type: 'EVENTS_UPDATED', events: list(text) }),
  um_bookmarks: (text) => writeNotchBookmarks(list(text)),
  birthdays_manual: (text) => kvSet({ occasions_manual: list(text) }),
};

export async function writeLive({ ls, cl, profile }) {
  assertCurrent();
  writing = true;
  try {
    // All of localStorage before anything waits, so no edit slips in between.
    for (const [key, value] of Object.entries(ls)) {
      if (value === null) rawLocal.remove(key);
      else rawLocal.set(key, value);
    }
    for (const [key, value] of Object.entries(ls)) {
      globalThis.dispatchEvent(new StorageEvent('storage', { key, newValue: value }));
      AFTER[key]?.(value);
    }
    if (Object.keys(cl).length) await kvSet(cl);
    if (profile) {
      const registry = await readRegistry();
      assertCurrent();
      await writeRegistry({
        ...registry,
        items: registry.items.map((p) => (p.id === registry.activeId ? { ...p, ...profile } : p)),
      });
      globalThis.dispatchEvent(new Event('um:profiles_changed'));
    }
  } finally {
    // Extension storage reports a write a moment later.
    setTimeout(() => { writing = false; }, 300);
  }
}

// ─── The record of this profile ───────────────────────────────────────────────

/** Null when there is none, or when it belongs to another account. */
export async function loadRecord(account) {
  const record = (await kvGet(RECORD_KEY))[RECORD_KEY];
  return record?.v === 1 && record.account === account ? record : null;
}

export async function saveRecord(record, account) {
  assertCurrent();
  await kvSet({ [RECORD_KEY]: { ...record, account } });
}

// ─── Earlier versions ─────────────────────────────────────────────────────────

/** @returns {Promise<{ at: number, reason: string, ls: Object, cl: Object }[]>} newest first */
export const readPoints = async () => (await kvGet(POINTS_KEY))[POINTS_KEY] ?? [];

export async function keepPoint({ ls, cl }, reason, at = Date.now()) {
  assertCurrent();
  const kept = { ...ls };
  delete kept[LEGACY_META_KEY];
  const points = [{ at, reason, ls: kept, cl }, ...(await readPoints())].slice(0, MAX_POINTS);
  await kvSet({ [POINTS_KEY]: points });
}

/**
 * Put an earlier version back. To sync this is an edit like any other, so the
 * other devices follow. What is here now is kept as a version first.
 */
export async function restorePoint(at) {
  const point = (await readPoints()).find((p) => p.at === at);
  if (!point) return false;
  const now = await readLive();
  await keepPoint(now, 'restore');
  const gone = Object.keys(now.ls).filter((key) => !(key in point.ls) && key !== LEGACY_META_KEY);
  await writeLive({ ls: { ...Object.fromEntries(gone.map((key) => [key, null])), ...point.ls }, cl: point.cl });
  return true;
}
