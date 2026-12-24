/**
 * Is there internet? One answer for a page or the service worker, and the
 * breaker every request goes through.
 *
 * Nothing here checks on a timer. What is known comes from two places:
 *   the browser   navigator.onLine and its online / offline events
 *   real requests three failures in a row against two different servers, with no
 *                 answer in between, also means "no internet" (Wi-Fi without a
 *                 connection behind it, which the browser reports as online)
 *
 * While offline `netFetch` refuses at once with an OfflineError and nothing goes
 * out. When only requests told us, one request is let through after a wait that
 * grows with each miss: any answer to it means we are back. Coming back to the
 * tab, or `tryAgain()` behind a button, asks once without waiting.
 *
 * Rule: call `netFetch`, never `fetch`, for anything on the internet.
 */

import { HOLIDAYS_URL } from '../constants/urls.js';

const MISSES = 3;
const SERVERS = 2;
const WAITS_MS = [30_000, 60_000, 120_000, 300_000];

/** Thrown in place of a request while there is no internet. */
export class OfflineError extends Error {
  constructor() {
    super('No internet');
    this.name = 'OfflineError';
  }
}

export const isOfflineError = (err) => err?.name === 'OfflineError';

const browserSaysOffline = () => globalThis.navigator?.onLine === false;

let down = browserSaysOffline() ? { by: 'browser' } : null; // { by, waits, retryAt, trying }
let misses = [];
const listeners = new Set();

const emit = () => {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch (err) {
      console.error('[online] listener error:', err);
    }
  }
};

function setDown(next) {
  const was = !!down;
  down = next;
  misses = [];
  if (was !== !!down) emit();
}

/** Tells `fn` when the answer changes. Returns the unsubscribe function. */
export function subscribeOnline(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const isOnline = () => !down;

/** May a request go out now? The first one after the wait is the test. */
export const mayRequest = () =>
  !down || (down.by === 'requests' && !down.trying && Date.now() >= down.retryAt);

/** A server answered. What it said does not matter: there is internet. */
export function sawAnswer() {
  misses = [];
  if (down && !browserSaysOffline()) setDown(null);
}

/** A request got no answer from `host`. */
export function sawNoAnswer(host) {
  if (browserSaysOffline()) {
    if (down?.by !== 'browser') setDown({ by: 'browser' });
    return;
  }
  if (down) {
    const waits = Math.min((down.waits ?? 0) + 1, WAITS_MS.length - 1);
    down = { by: 'requests', waits, retryAt: Date.now() + WAITS_MS[waits] };
    return;
  }
  misses.push(host);
  if (misses.length >= MISSES && new Set(misses).size >= SERVERS) {
    setDown({ by: 'requests', waits: 0, retryAt: Date.now() + WAITS_MS[0] });
  }
}

const hostOf = (input) => {
  try {
    return new URL(String(input?.url ?? input), globalThis.location?.href).host;
  } catch {
    return '';
  }
};

/**
 * `fetch` that knows about the connection.
 *
 * @param {RequestInfo | URL} input
 * @param {RequestInit} [init]
 * @param {{ anySite?: boolean }} [options] anySite: an address the user typed, or
 *   one that ad blockers stop. It may fail on its own, so a failure says nothing
 *   about the internet.
 */
export async function netFetch(input, init, { anySite = false } = {}) {
  // Only a server we know can tell that we are back.
  if (anySite ? down : !mayRequest()) throw new OfflineError();
  if (down) down.trying = true;
  try {
    const res = await fetch(input, init);
    sawAnswer();
    return res;
  } catch (err) {
    // Canceled by us: that is no news either way.
    if (err?.name !== 'AbortError' && !anySite) sawNoAnswer(hostOf(input));
    throw browserSaysOffline() ? new OfflineError() : err;
  } finally {
    if (down) down.trying = false;
  }
}

/**
 * Ask once, now: someone pressed Try again or came back to the tab. Only when
 * requests told us, the browser says by itself when it is back.
 * @returns {Promise<boolean>} is there internet
 */
export async function tryAgain() {
  if (down?.by !== 'requests' || down.trying) return isOnline();
  down.retryAt = 0;
  await netFetch(HOLIDAYS_URL, { method: 'HEAD', cache: 'no-store' }).catch(() => {});
  return isOnline();
}

globalThis.addEventListener?.('offline', () => setDown({ by: 'browser' }));
globalThis.addEventListener?.('online', () => setDown(null));
globalThis.document?.addEventListener('visibilitychange', () => {
  if (!document.hidden) tryAgain();
});
