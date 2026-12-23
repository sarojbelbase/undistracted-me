/**
 * Copies of page state in chrome.storage.local, for the service worker and the
 * content scripts.
 *
 * A new tab repeats every one of them, and a write that changes nothing still
 * costs one (in Firefox it also wakes every open page). So what a page repeats
 * as it loads goes through `mirrorState`, which waits a moment, reads those keys
 * once and writes only what differs. A change the worker may act on at once
 * goes through `writeMirror`.
 */

const area = () => globalThis.chrome?.storage?.local ?? null;

/** JSON with sorted keys: storage does not keep the order they were written in. */
const canonical = (value) =>
  JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );

export const sameValue = (a, b) => canonical(a) === canonical(b);

let waiting = {}; // asked for, not read yet
let reading = {}; // being compared with storage
let timer = null;
let queue = Promise.resolve();

async function flush() {
  const storage = area();
  reading = waiting;
  waiting = {};
  const keys = Object.keys(reading);
  if (!storage || !keys.length) return;
  let stored = {};
  try {
    stored = (await storage.get(keys)) ?? {};
  } catch { /* cannot compare: write it all */ }
  const changed = Object.fromEntries(
    Object.entries(reading).filter(([key, value]) => !(key in stored) || !sameValue(stored[key], value)),
  );
  if (!Object.keys(changed).length) return;
  try {
    await storage.set(changed);
  } catch { /* best effort: the page keeps the source of truth */ }
}

/** Write soon, and only what storage does not already hold. */
export function mirrorState(values) {
  if (!area()) return;
  Object.assign(waiting, values);
  timer ??= setTimeout(() => {
    timer = null;
    queue = queue.then(flush);
  }, 0);
}

/** Write now. A value still waiting for the same key is older and is dropped. */
export function writeMirror(values) {
  for (const key of Object.keys(values)) {
    delete waiting[key];
    delete reading[key];
  }
  return area()?.set(values);
}

/** Resolves once everything asked of `mirrorState` has been dealt with. */
export function mirrorsSettled() {
  return new Promise((resolve) => setTimeout(resolve, 0)).then(() => queue);
}
