/**
 * Profile event bus: a tiny, dependency-free pub/sub.
 *
 * UI stores and non-React modules subscribe here so they can react to profile
 * changes without importing each other. Deliberately framework agnostic: no
 * DOM, React or Zustand imports, so it is testable in isolation.
 *
 * @since 4.9.0
 */

/** Events the applier (and future callers) emit. */
export const PROFILE_EVENTS = Object.freeze({
  CHANGED: 'profile-changed',
});

/** event name -> ordered list of listeners. */
const listeners = new Map();

/**
 * Subscribe to an event. Returns an unsubscribe function that removes the
 * listener once (safe to call more than once).
 *
 * @param {string} event Event name (use a `PROFILE_EVENTS` constant).
 * @param {(payload: any) => void} fn Listener to invoke on emit.
 * @returns {() => void} Unsubscribe function.
 */
export function subscribe(event, fn) {
  if (typeof fn !== 'function') return () => {};
  const bucket = listeners.get(event) ?? [];
  listeners.set(event, [...bucket, fn]);

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    const current = listeners.get(event) ?? [];
    const index = current.indexOf(fn);
    if (index >= 0) current.splice(index, 1);
  };
}

/**
 * Emit an event to every subscriber, in subscription order. A throwing
 * listener never breaks the emitter: its error is swallowed so the remaining
 * listeners still run.
 *
 * @param {string} event Event name.
 * @param {any} payload Payload passed to each listener.
 */
export function emit(event, payload) {
  const bucket = listeners.get(event);
  if (!bucket) return;
  for (const fn of [...bucket]) {
    try {
      fn(payload);
    } catch {
      /* a single listener must never break the emitter */
    }
  }
}
