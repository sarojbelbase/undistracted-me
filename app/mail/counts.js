/**
 * Unread mail counts: where they are kept and how they are read again. Runs in a
 * page and in the service worker.
 *
 * Stored in chrome.storage.local under `um_mail_unread`, one entry per profile:
 * `{ messages, threads, at, state, scope }`. Numbers only, no address and no
 * subject. `scope` is what was counted. A website has no chrome.storage, so the
 * count of its one profile stays in memory.
 *
 * The worker cannot read the settings of the profile in use (localStorage), so
 * there a stored entry means it is on. Turning it off deletes the entry.
 */
import { cleanMailUnread } from '../constants/defaults';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { rawChrome, rawLocal } from '../profiles/fence';
import { JOURNAL_KEY, parkedKey } from '../profiles/keys';
import { kvGet } from '../profiles/kv';
import { readRegistry } from '../profiles/registry';
import { accessTokenFor, getGoogleTokenState, readGoogleTokens } from '../utilities/googleAuth';
import { isOnline } from '../utilities/online';
import { fetchUnread } from './gmail';

const KEY = STORAGE_KEYS.MAIL_UNREAD;
const TOKENS = STORAGE_KEYS.MAIL_TOKENS;
const LOCK = 'um-mail';

export const FRESH_MS = 2 * 60_000;
export const PARKED_FRESH_MS = 10 * 60_000;

const inPage = () => !!globalThis.localStorage;
const session = () => globalThis.chrome?.storage?.session ?? null;

let memory = {};
const listeners = new Set();

/** Hears of every change this page or worker makes. */
export function subscribeCounts(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function readCounts() {
  const area = rawChrome();
  if (!area) return memory;
  return (await area.get(KEY))?.[KEY] ?? {};
}

/** One writer at a time. `edit` returns the new counts, or null to leave them. */
const change = (edit) => {
  const run = async () => {
    const next = await edit(await readCounts());
    if (!next) return;
    const area = rawChrome();
    if (area) await area.set({ [KEY]: next });
    else memory = next;
    listeners.forEach((listener) => listener(next));
  };
  return globalThis.navigator?.locks ? navigator.locks.request(LOCK, run) : run();
};

const without = (all, id) => {
  const { [id]: _gone, ...rest } = all;
  return rest;
};

const readTokens = async () => (await session()?.get(TOKENS))?.[TOKENS] ?? {};

async function dropToken(id) {
  const all = await readTokens();
  if (all[id]) await session().set({ [TOKENS]: without(all, id) });
}

/** A token for a sign-in that must not be written back, renewed once an hour at most. */
async function sessionToken(id, tokens, { renew = false } = {}) {
  if (!tokens) return { token: null, reason: 'signed_out' };
  const kept = (await readTokens())[id];
  if (!renew && kept && kept.expiresAt - Date.now() > 30_000) return kept;
  const got = await accessTokenFor(tokens, { renew });
  if (got.token && got.token !== tokens.access_token) {
    await session()?.set({ [TOKENS]: { ...(await readTokens()), [id]: got } });
  }
  return got;
}

/** The count, or why there is none: `{ state }` to store, `{ error }` to leave alone. */
async function count(getToken, scope) {
  let { token, reason } = await getToken();
  for (let renewed = false; ; renewed = true) {
    if (!token) return reason === 'signed_out' ? { state: 'signed_out' } : { error: 'offline' };
    try {
      return { ...(await fetchUnread(token, scope)), state: 'ok' };
    } catch (err) {
      if (err.code === 'no_permission') return { state: err.code };
      if (err.code !== 'signed_out') return { error: err.code ?? 'failed' };
      if (renewed) return { state: 'signed_out' };
      ({ token, reason } = await getToken({ renew: true }));
    }
  }
}

const scopeIn = (raw) => {
  try {
    return cleanMailUnread(JSON.parse(raw)?.state?.mailUnread);
  } catch {
    return 'off';
  }
};

const liveScope = (all, id) =>
  (inPage() ? scopeIn(rawLocal.get(STORAGE_KEYS.SETTINGS)) : cleanMailUnread(all[id]?.scope));

const readParked = async (id) => (await kvGet(parkedKey(id)))[parkedKey(id)];

/** Ask Gmail about the profile in use. Stores nothing. */
export async function countLive(id, scope) {
  const stored = await readGoogleTokens();
  const mark = stored?.refresh_token ?? null;
  // The page renews through the sign-in helper. The worker writes no sign-in.
  if (inPage()) await dropToken(id);
  const getToken = inPage() ? getGoogleTokenState : (options) => sessionToken(id, stored, options);
  return { ...(await count(getToken, scope)), mark };
}

const entry = ({ messages = 0, threads = 0, state }, scope) =>
  ({ messages, threads, at: Date.now(), state, scope });

/** Keep a count of the profile in use, unless something moved while it was read. */
export const saveLive = (id, scope, counted) =>
  change(async (all) => {
    const registry = await readRegistry();
    // Half way through a switch the sign-in and the list may not agree yet.
    if (rawLocal.get(JOURNAL_KEY)) return null;
    if (registry.activeId !== id || liveScope(all, id) !== scope) return null;
    // Signed out, or another account, while the request ran.
    if (((await readGoogleTokens())?.refresh_token ?? null) !== counted.mark) return null;
    return { ...all, [id]: entry(counted, scope) };
  });

const saveParked = (id, scope, counted, mark) =>
  change(async (all) => {
    const registry = await readRegistry();
    if (registry.activeId === id || !registry.items.some((p) => p.id === id)) return null;
    const parked = await readParked(id);
    if (scopeIn(parked?.ls?.[STORAGE_KEYS.SETTINGS]) !== scope) return null;
    if ((parked.cl?.google_tokens?.refresh_token ?? null) !== mark) return null;
    return { ...all, [id]: entry(counted, scope) };
  });

/** Delete the count of a profile: turned off, signed out or removed. */
export async function forgetMail(id) {
  await change((all) => (all[id] ? without(all, id) : null));
  await dropToken(id);
}

const running = new Map();
/** Calls for the same thing while one runs share it. */
const once = (key, run) => {
  if (!running.has(key)) running.set(key, run().finally(() => running.delete(key)));
  return running.get(key);
};

/**
 * Count the profile in use again. Does nothing when it is off, when offline or
 * when the last count is younger than `maxAge`.
 *
 * @returns {Promise<{ state?: string, error?: string } | null>} null when nothing was asked
 */
export async function refreshMail({ profileId, maxAge = FRESH_MS } = {}) {
  if (!isOnline()) return null;
  const { activeId } = await readRegistry();
  const id = profileId ?? activeId;
  if (id !== activeId) return null;
  const all = await readCounts();
  const scope = liveScope(all, id);
  if (scope === 'off') return null;
  const known = all[id];
  if (known?.scope === scope && Date.now() - known.at < maxAge) return null;
  const mark = (await readGoogleTokens())?.refresh_token ?? null;
  return once(`${id}:${scope}:${mark}`, async () => {
    const counted = await countLive(id, scope);
    if (!counted.error) await saveLive(id, scope, counted);
    return counted;
  });
}

async function countParked(id, maxAge) {
  const parked = await readParked(id);
  const scope = scopeIn(parked?.ls?.[STORAGE_KEYS.SETTINGS]);
  const known = (await readCounts())[id];
  if (scope === 'off') {
    if (known) await forgetMail(id);
    return;
  }
  if (known?.scope === scope && Date.now() - known.at < maxAge) return;
  const tokens = parked.cl?.google_tokens ?? null;
  const counted = await count((options) => sessionToken(id, tokens, options), scope);
  if (!counted.error) await saveParked(id, scope, counted, tokens?.refresh_token ?? null);
}

/** Count the profiles that are not in use. Reads their parked setup, never writes it. */
export async function refreshParkedMail({ maxAge = PARKED_FRESH_MS } = {}) {
  if (!rawChrome() || !isOnline()) return;
  await once('parked', async () => {
    const { items, activeId } = await readRegistry();
    // Profiles that are gone take their counts with them.
    for (const id of Object.keys(await readCounts())) {
      if (!items.some((p) => p.id === id)) await forgetMail(id);
    }
    for (const { id } of items) {
      if (id !== activeId) await countParked(id, maxAge).catch(() => {});
    }
  });
}
