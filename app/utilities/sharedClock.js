/**
 * Shared clock: one aligned timer per visible page drives every clock in it.
 *
 * Why not one leader tab for all of them: Chrome slows a tab that has been
 * hidden for a few minutes to one timer a minute. When the oldest (hidden) tab
 * ticked for the others, the tab you were looking at got one tick a minute and
 * showed the wrong time for up to a minute.
 *
 * - Ticks fire just after each whole second, so clocks flip on time.
 * - A hidden page stops ticking. It redraws at once when it is shown again.
 * - Work that must happen while hidden (ending a focus session, a countdown
 *   alert) subscribes with `{ background: true }`.
 *
 * useEffect(() => onClockTick(update), [update]);
 */

/** fn -> whether it also runs while the page is hidden. */
const listeners = new Map();
let timer = null;

function notify(backgroundOnly) {
  listeners.forEach((background, fn) => {
    if (backgroundOnly && !background) return;
    // One throwing listener must not starve every other clock.
    try {
      fn();
    } catch (err) {
      console.error('[sharedClock] listener error:', err);
    }
  });
}

const needed = () =>
  document.hidden ? [...listeners.values()].some(Boolean) : listeners.size > 0;

function schedule() {
  clearTimeout(timer);
  timer = needed()
    ? setTimeout(() => {
        notify(document.hidden);
        schedule();
      }, 1005 - (Date.now() % 1000))
    : null;
}

if (globalThis.document) {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) notify(false);
    schedule();
  });
  // A page restored from the back/forward cache keeps its listeners but not
  // necessarily its timer.
  globalThis.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    notify(false);
    schedule();
  });
}

/**
 * Calls `fn` now and then every second.
 *
 * @param {() => void} fn
 * @param {{ background?: boolean }} [options] keep calling while the page is hidden
 * @returns {() => void} unsubscribe (pass straight to useEffect's return)
 */
export function onClockTick(fn, { background = false } = {}) {
  listeners.set(fn, background);
  fn();
  if (globalThis.document && timer === null) schedule();
  return () => {
    listeners.delete(fn);
    if (globalThis.document && !needed()) {
      clearTimeout(timer);
      timer = null;
    }
  };
}
