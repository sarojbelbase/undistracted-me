/**
 * Parking one workspace and bringing back another.
 *
 * The keys in localStorage and chrome.storage.local always belong to the profile
 * in use, so nothing else in the app has to know about profiles. A switch:
 *
 *   1. asks the other tabs to save and stop writing,
 *   2. writes a journal entry,
 *   3. parks the live workspace and reads it back to be sure,
 *   4. puts the other workspace in its place,
 *   5. names the new active profile, clears the journal and moves the epoch,
 *      which reloads every open page.
 *
 * Cut short before 3 is done, nothing has changed. Cut short later, `recover`
 * runs 4 and 5 again from the parked copies: both can be repeated safely.
 */
import {
  ARRIVED_KEY, CARRIED_SETTINGS, EPOCH_KEY, JOURNAL_KEY, REQUEST_KEY, isWorkspaceKey, parkedKey,
} from './keys';
import { freeze, rawChrome, rawLocal, reload, tellPages, thaw } from './fence';
import { kvGet, kvRemove, kvSet } from './kv';
import { HOME_ID, readRegistry, writeRegistry } from './registry';
import { mirrorsSettled } from '../utilities/mirrorStorage';

const SETTINGS_KEY = 'undistracted_settings';
const LOCK = 'um-profiles';
/** For the last debounced writes (Pocket waits 100 ms). */
const SETTLE_MS = 150;

/** The sync engine holds this for one round (sync/engine.js). */
export const SYNC_LOCK = 'um-sync';
const SYNC_WAIT_MS = 3_000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 12);

/** One switch at a time, across every open tab. */
export const withProfileLock = (fn) =>
  globalThis.navigator?.locks ? navigator.locks.request(LOCK, fn) : fn();

/**
 * Let a running sync round end first. One that hangs is not waited for: the
 * frozen page it runs in can no longer save or send anything.
 */
async function afterSync(fn) {
  if (!globalThis.navigator?.locks) return fn();
  let started = false;
  const run = () => {
    started = true;
    return fn();
  };
  try {
    return await navigator.locks.request(SYNC_LOCK, { signal: AbortSignal.timeout(SYNC_WAIT_MS) }, run);
  } catch (err) {
    if (started) throw err;
    return run();
  }
}

/** Everything the profile in use has stored. */
async function captureLive() {
  const ls = {};
  for (const key of rawLocal.keys()) {
    if (isWorkspaceKey(key)) ls[key] = rawLocal.get(key);
  }
  const cl = {};
  const area = rawChrome();
  if (area) {
    const all = (await area.get(null)) ?? {};
    for (const [key, value] of Object.entries(all)) if (isWorkspaceKey(key)) cl[key] = value;
  }
  return { ls, cl };
}

/** Make the live keys exactly `workspace`. Safe to run twice. */
async function restoreLive({ ls = {}, cl = {} }) {
  // Remove first: the two together may not fit.
  for (const key of rawLocal.keys()) {
    if (isWorkspaceKey(key) && !(key in ls)) rawLocal.remove(key);
  }
  for (const [key, value] of Object.entries(ls)) rawLocal.set(key, value);

  const area = rawChrome();
  if (area) {
    const gone = Object.keys((await area.get(null)) ?? {}).filter((key) => isWorkspaceKey(key) && !(key in cl));
    if (gone.length) await area.remove(gone);
    if (Object.keys(cl).length) await area.set(cl);
  }
  // Held in memory for the old account.
  await globalThis.chrome?.storage?.session?.remove?.('gtasks_cache');
}

const readSettings = (ls) => {
  try {
    return JSON.parse(ls[SETTINGS_KEY]) ?? {};
  } catch {
    return {};
  }
};

/** Copy the settings that hold for the whole browser into the next workspace. */
function carrySettings(from, to) {
  const source = readSettings(from.ls).state ?? {};
  const carried = Object.fromEntries(
    CARRIED_SETTINGS.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]),
  );
  if (!Object.keys(carried).length) return to;
  const target = readSettings(to.ls);
  // The settings store upgrades by version: a new workspace starts at this one.
  const version = target.version ?? readSettings(from.ls).version;
  const next = { ...target, version, state: { ...target.state, ...carried } };
  return { ...to, ls: { ...to.ls, [SETTINGS_KEY]: JSON.stringify(next) } };
}

async function finish(registry, journal) {
  const items = registry.items.filter((p) => p.id !== journal.forget);
  await writeRegistry({ ...registry, items, activeId: journal.to });
  await kvRemove(REQUEST_KEY);
  rawLocal.remove(JOURNAL_KEY);
  rawLocal.set(ARRIVED_KEY, journal.to);
  rawLocal.set(EPOCH_KEY, journal.id);
  // The live keys are the only copy that counts from here on.
  await kvRemove([parkedKey(journal.to), ...(journal.forget ? [parkedKey(journal.forget)] : [])]);
}

async function bringIn(registry, journal, parked) {
  const next = (await kvGet(parkedKey(journal.to)))[parkedKey(journal.to)] ?? { ls: {}, cl: {} };
  await restoreLive(carrySettings(parked, next));
  await finish(registry, journal);
}

/** Has the parked copy arrived whole? */
const sameSize = (a, b) =>
  Object.keys(a?.ls ?? {}).length === Object.keys(b.ls).length &&
  Object.keys(a?.cl ?? {}).length === Object.keys(b.cl).length;

/**
 * Switch to another profile. Every open page reloads when it is done.
 * Rejects with the old profile untouched when it cannot be parked.
 *
 * @param {string} id
 * @param {{ forget?: boolean }} [options] `forget` also removes the profile you leave
 */
export function switchWorkspace(id, { forget = false } = {}) {
  return withProfileLock(() => afterSync(async () => {
    const registry = await readRegistry();
    if (registry.activeId === id) return false;
    if (!registry.items.some((p) => p.id === id)) throw new Error('unknown_profile');

    globalThis.dispatchEvent?.(new Event('um:flush'));
    tellPages('freeze');
    await mirrorsSettled();
    await wait(SETTLE_MS);

    const journal = {
      id: newId(),
      from: registry.activeId,
      to: id,
      ...(forget && registry.activeId !== HOME_ID ? { forget: registry.activeId } : {}),
    };
    const from = parkedKey(journal.from);
    freeze();
    try {
      const live = await captureLive();
      const parked = { v: 1, journal: journal.id, at: Date.now(), ...live };
      await kvSet({ [from]: parked });
      const back = (await kvGet(from))[from];
      if (back?.journal !== journal.id || !sameSize(back, live)) throw new Error('not_parked');
      // From here on a crash is finished by `recover`, not undone.
      rawLocal.set(JOURNAL_KEY, JSON.stringify(journal));
      await bringIn(registry, journal, parked);
    } catch (err) {
      if (rawLocal.get(JOURNAL_KEY)) {
        reload(); // half way: the next start finishes it
      } else {
        await kvRemove(from).catch(() => {});
        thaw();
        tellPages('thaw');
      }
      throw err;
    }
    reload();
    return true;
  }));
}

/** True when a switch did not finish. Read before anything renders. */
export const needsRecovery = () => !!rawLocal.get(JOURNAL_KEY);

/** Tries before the switch is given up and the old profile put back. */
const MAX_TRIES = 2;

/** Finish what a closed tab or a crash left behind, then start this page over. */
export function recover() {
  freeze();
  return withProfileLock(async () => {
    let journal = null;
    try {
      journal = JSON.parse(rawLocal.get(JOURNAL_KEY));
    } catch { /* unreadable: treated as absent */ }
    if (journal?.to) {
      const tries = (journal.tries ?? 0) + 1;
      rawLocal.set(JOURNAL_KEY, JSON.stringify({ ...journal, tries }));
      const registry = await readRegistry();
      const parked = (await kvGet(parkedKey(journal.from)))[parkedKey(journal.from)];
      if (registry.activeId === journal.to) await finish(registry, journal);
      else if (parked?.journal === journal.id) {
        if (tries <= MAX_TRIES) await bringIn(registry, journal, parked);
        else await restoreLive(parked);
      }
    }
    rawLocal.remove(JOURNAL_KEY);
  }).catch(() => {}).finally(reload);
}

/** Store a workspace for a profile that has never been in use. */
export const parkNew = (id, workspace) =>
  kvSet({ [parkedKey(id)]: { v: 1, journal: null, at: Date.now(), ls: {}, cl: {}, ...workspace } });

export const dropParked = (id) => kvRemove(parkedKey(id));
