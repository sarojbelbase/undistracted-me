/**
 * notchMirrors: best-effort copies of localStorage-backed state into
 * chrome.storage.local.
 *
 * The new-tab notch content script can only read chrome.storage.local (it has
 * no localStorage access), so the pomodoro timer, bookmarks and task counts are
 * mirrored there on every source-of-truth write. The notch recomputes live
 * values (for example remaining time from `endTime`) and never writes back.
 *
 * Every helper is a no-op outside the extension (unit tests, web dev) where
 * chrome.storage is unavailable.
 *
 * @since 5.2.0
 */

const NOTCH_POMODORO_KEY = 'um_notch_pomodoro';
const NOTCH_BOOKMARKS_KEY = 'um_notch_bookmarks';
const NOTCH_TASKS_KEY = 'um_notch_tasks';
const NOTCH_THEME_KEY = 'um_notch_theme';
const MAX_NOTCH_BOOKMARKS = 10;

/** chrome.storage.local, or null when the extension APIs are unavailable. */
function getLocalStorage() {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return null; // eslint-disable-line no-undef
  return chrome.storage.local; // eslint-disable-line no-undef
}

/** Write one key, swallowing quota/context errors: the mirror is best-effort. */
function setKey(key, value) {
  const storage = getLocalStorage();
  if (!storage) return;
  try {
    const result = storage.set({ [key]: value });
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch {
    /* storage unavailable or full: keep the source of truth untouched */
  }
}

/**
 * Mirror the running pomodoro session (or clear it).
 *
 * The live `remaining` value is deliberately NOT stored: the notch derives it
 * from `endTime - Date.now()`, so the mirror stays correct while the widget is
 * unmounted. A paused or finished session is written as `null`.
 *
 * @param {object|null} state
 * @param {boolean} state.running
 * @param {number} state.endTime - wall-clock deadline (Date.now() based)
 * @param {number} state.duration - total session length in seconds
 * @param {'focus'|'break'|'longBreak'} state.sessionType
 * @param {string} state.preset - e.g. "25 min" / "5m break"
 * @param {'canvas'|'focus'|'note'|'website'} [state.source] - where the session started
 * @param {'app'|'sw'} [state.owner] - 'sw' while a website-started session is still
 *   driven by the service worker (alarm); 'app' once a new tab owns the timer
 * @param {string} [state.id] - session id, so the alarm can tell stale from current
 * @param {string} [state.host] - site a notch-started session began on
 */
export function writeNotchPomodoro(state) {
  const isRunning = Boolean(state?.running) && state?.endTime != null;
  setKey(NOTCH_POMODORO_KEY, isRunning ? {
    running: true,
    endTime: state.endTime,
    duration: state.duration ?? 0,
    sessionType: state.sessionType ?? 'focus',
    preset: state.preset ?? '',
    source: state.source ?? 'canvas',
    owner: state.owner ?? 'app',
    id: state.id ?? null,
    host: state.host ?? null,
  } : null);
}

/**
 * Mirror the bookmark list, capped to the 10 most recent entries.
 *
 * @param {Array<{url: string, title?: string, addedAt?: number}>} bookmarks
 */
export function writeNotchBookmarks(bookmarks) {
  const list = (Array.isArray(bookmarks) ? bookmarks : [])
    .filter((b) => b && b.url)
    .slice(0, MAX_NOTCH_BOOKMARKS)
    .map((b) => ({
      url: b.url,
      title: b.title ?? b.url,
      addedAt: typeof b.addedAt === 'number' ? b.addedAt : Date.now(),
    }));
  setKey(NOTCH_BOOKMARKS_KEY, list);
}

/**
 * Mirror the pending/due task counts and the top pending tasks for the notch.
 *
 * `top` is the ranked list produced by `taskNotchStats` (up to three entries of
 * `{ id, title, due }`); it is written straight through and defaults to `[]`.
 *
 * @param {{
 *   pending?: number,
 *   dueSoon?: number,
 *   overdue?: number,
 *   top?: Array<{id?: string, title?: string, due?: string|null}>,
 * }} stats
 */
export function writeNotchTasks(stats) {
  setKey(NOTCH_TASKS_KEY, {
    pending: Math.max(0, Number(stats?.pending) || 0),
    dueSoon: Math.max(0, Number(stats?.dueSoon) || 0),
    overdue: Math.max(0, Number(stats?.overdue) || 0),
    top: Array.isArray(stats?.top) ? stats.top : [],
  });
}

/**
 * Mirror the app's resolved look so the notch on other sites matches it: whether
 * the canvas is dark right now (after "Auto" has been resolved by sunrise and
 * sunset) and the accent with its readable foreground, in the tone for that mode.
 *
 * @param {{dark: boolean, accent: string, fg: string}} theme
 */
export function writeNotchTheme(theme) {
  setKey(NOTCH_THEME_KEY, { dark: theme.dark !== false, accent: theme.accent, fg: theme.fg });
}
