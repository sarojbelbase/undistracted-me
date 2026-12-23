/**
 * When to sync. There is nothing to press: a round starts a moment after a
 * change, when a tab opens or comes back, and every half minute while you look.
 *
 * The round itself is in cycle.js.
 */
import { isStale, onLocalWrite, rawLocal } from '../profiles/fence';
import { SYNC_LOCK } from '../profiles/workspace';
import { getGoogleTokenState } from '../utilities/googleAuth';
import { isOnline, subscribeOnline } from '../utilities/online';
import { runCycle } from './cycle';
import { createDrive } from './drive';
import { LEGACY_META_KEY } from './legacy';
import { assertCurrent, isWriting, keepPoint, loadRecord, readLive, saveRecord, writeLive } from './live';
import { CL_KEYS, isSyncedKey } from './map';
import { useSyncStore } from './useSyncStore';

/** When any tab of this profile last finished a round. */
const DONE_KEY = 'um_sync_at';

const AFTER_EDIT_MS = 2_500;
const MAX_WAIT_MS = 10_000;
const POLL_MS = 30_000;
const IDLE_POLL_MS = 5 * 60_000;
const IDLE_AFTER_MS = 5 * 60_000;
const MAX_BACKOFF_MS = 15 * 60_000;
/** For Pocket and subscriptions, which save a tenth of a second late. */
const FLUSH_MS = 150;

/** These need the user: asking Drive again would not help. */
const NEEDS_USER = new Set(['signed_out', 'no_access', 'newer']);

let account = null; // whose Drive, as an id (see accountId in useProfilesStore.js)
let editTimer = null;
let firstEditAt = 0;
let pollTimer = null;
let running = null;
let failures = 0;
let lastActiveAt = Date.now();

const status = (patch) => useSyncStore.setState(patch);
const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 12);
const lastDone = () => Number(rawLocal.get(DONE_KEY)) || 0;

const drive = createDrive(async (options) => {
  assertCurrent();
  const state = await getGoogleTokenState(options);
  assertCurrent(); // a token read after a switch belongs to someone else
  return state;
});

const portsFor = (who) => ({
  drive,
  load: () => loadRecord(who),
  save: (record) => saveRecord(record, who),
  read: readLive,
  write: writeLive,
  keepPoint,
  now: () => Date.now(),
  newId,
  async flush(hasNews) {
    if (!hasNews) return;
    globalThis.dispatchEvent(new Event('um:flush'));
    await new Promise((resolve) => setTimeout(resolve, FLUSH_MS));
  },
});

/** Run `fn` while no tab is in a round. */
export const whenIdle = (fn) =>
  globalThis.navigator?.locks ? navigator.locks.request(SYNC_LOCK, fn) : fn();

async function round() {
  const who = account;
  if (!who || isStale()) return null;
  clearTimeout(editTimer);
  editTimer = null;
  firstEditAt = 0;
  status({ state: 'syncing' });
  try {
    const result = await whenIdle(() => {
      assertCurrent();
      return runCycle(portsFor(who));
    });
    failures = 0;
    const at = Date.now();
    if (!isStale()) {
      rawLocal.set(DONE_KEY, String(at));
      if (result.first) rawLocal.remove(LEGACY_META_KEY);
    }
    if (who === account) status({ state: result.newer ? 'newer' : 'idle', lastAt: at, joining: false });
    return result;
  } catch (err) {
    if (err?.code === 'stale' || who !== account) return null;
    if (!err?.code) console.error('[sync]', err);
    failures += 1;
    status({ state: err?.code ?? 'failed', joining: false });
    return null;
  } finally {
    schedulePoll();
  }
}

/** Sync now. A call during a round waits for it, then runs one more. */
let again = null;
export function syncNow() {
  if (!running) {
    running = round().finally(() => { running = null; });
    return running;
  }
  again ??= running.then(() => {
    again = null;
    return syncNow();
  });
  return again;
}

/** Something of the user's changed. */
export function edited() {
  if (!account || isWriting()) return;
  const now = Date.now();
  firstEditAt ||= now;
  clearTimeout(editTimer);
  editTimer = setTimeout(syncNow, Math.max(0, Math.min(AFTER_EDIT_MS, firstEditAt + MAX_WAIT_MS - now)));
}

/** Are there edits that no round has picked up yet? */
export const hasUnsent = () => !!account && (editTimer !== null || running !== null);

function schedulePoll() {
  clearTimeout(pollTimer);
  if (!account || document.visibilityState !== 'visible') return;
  if (NEEDS_USER.has(useSyncStore.getState().state)) return;
  const calm = Date.now() - lastActiveAt > IDLE_AFTER_MS ? IDLE_POLL_MS : POLL_MS;
  const wait = failures ? Math.min(MAX_BACKOFF_MS, POLL_MS * 2 ** (failures - 1)) : calm;
  // Tabs that woke together should not all ask together.
  pollTimer = setTimeout(poll, wait + Math.random() * 2_000);
}

function poll() {
  if (document.visibilityState !== 'visible') return;
  // Another tab just did it, and its changes reached this one already.
  if (!failures && Date.now() - lastDone() < POLL_MS - 5_000) {
    status({ lastAt: lastDone() });
    schedulePoll();
  } else syncNow();
}

function wake() {
  lastActiveAt = Date.now();
  if (!account) return;
  if (Date.now() - lastDone() > 5_000 || failures) syncNow();
  else schedulePoll();
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  onLocalWrite((key) => { if (isSyncedKey(key)) edited(); });
  globalThis.chrome?.storage?.onChanged?.addListener?.((changes, area) => {
    if (area === 'local' && CL_KEYS.some((key) => key in changes)) edited();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') wake();
    else {
      clearTimeout(pollTimer);
      if (editTimer) syncNow();
    }
  });
  subscribeOnline(() => { if (isOnline()) wake(); });
  for (const event of ['pointerdown', 'keydown']) {
    globalThis.addEventListener(event, () => {
      const wasIdle = Date.now() - lastActiveAt > IDLE_AFTER_MS;
      lastActiveAt = Date.now();
      if (wasIdle) wake();
    }, { passive: true, capture: true });
  }
}

/**
 * Sync this profile with the account it belongs to.
 * @param {string} who an id for the account, never the address itself
 */
export function startSync(who) {
  if (who === account) return syncNow();
  account = who;
  failures = 0;
  const lastAt = lastDone();
  status({ state: 'idle', lastAt, joining: !lastAt });
  listen();
  return syncNow();
}

/** @param {string} [state] why: `off`, or `signed_out` when it ended by itself */
export function stopSync(state = 'off') {
  account = null;
  clearTimeout(editTimer);
  clearTimeout(pollTimer);
  editTimer = null;
  status({ state, joining: false });
}
