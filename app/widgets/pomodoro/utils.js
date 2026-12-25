import { MAX_HISTORY, HISTORY_STORAGE_KEY, SESSION_TYPE, PHASE, SOURCE } from './constants';
import { playChime, playBreakChime } from './chime';
import { sendToServiceWorker } from '../../utilities/chrome';
import { STORAGE_KEYS } from '../../constants/storageKeys';
import { useReviewPromptStore } from '../../components/ReviewPrompt/reviewPromptStore';
import { writeNotchPomodoro } from '../../utilities/notchMirrors';

// Re-export PRESETS so Focus Mode (panels/Pomodoro.jsx) doesn't break.
// New code should import from './constants' directly.
export { PRESETS } from './constants';

/**
 * Fire the user-facing completion signals (chime + notification) for a finished
 * pomodoro session. Shared by the canvas widget and Focus Mode so completion
 * works regardless of which view is currently active.
 *
 * Does NOT write session history: the canvas widget defers that to the "Done"
 * button (to capture the note), while Focus Mode saves it immediately itself.
 */
export function firePomodoroComplete({ sessionType, preset, soundEnabled = true }) {
  const isFocus = sessionType === SESSION_TYPE.FOCUS;
  if (soundEnabled) {
    if (isFocus) playChime();
    else playBreakChime();
  }
  if (isFocus) {
    sendToServiceWorker({ type: 'POMODORO_DONE', preset });
  }
}

/**
 * Persist a freshly-started break timer to the shared datahub (both the Focus
 * Mode sync key and the per-widget persist key). Used by Focus Mode to auto-start
 * a break when a focus session completes there: the canvas widget isn't mounted,
 * so the break state must be written directly so it ticks correctly on remount.
 */
export function persistBreakTimer({ breakDuration = 5, soundEnabled = true, source = SOURCE.CANVAS, host = '' }) {
  const breakSecs = Math.round(breakDuration * 60);
  const endTime = Date.now() + breakSecs * 1000;
  const preset = `${breakDuration}m break`;

  localStorage.setItem(STORAGE_KEYS.pomodoroTimerState('pomodoro'), JSON.stringify({
    phase: PHASE.BREAK,
    preset,
    duration: breakSecs,
    remaining: breakSecs,
    running: true,
    sessionType: SESSION_TYPE.BREAK,
    endTime,
    source,
    host,
  }));

  localStorage.setItem(STORAGE_KEYS.POMODORO, JSON.stringify({
    running: true,
    remaining: breakSecs,
    endTime,
    total: breakSecs,
    preset,
    sessionType: SESSION_TYPE.BREAK,
    soundEnabled,
    source,
    host,
  }));

  writeNotchPomodoro({
    running: true,
    endTime,
    duration: breakSecs,
    sessionType: SESSION_TYPE.BREAK,
    preset,
    source,
    host,
  });
}

/**
 * Start a focus (or break) session from outside the canvas widget, e.g. the
 * Note Mode top bar where the Pomodoro widget is unmounted. Writes the same
 * three records the running widget writes: the per-widget timer state (so the
 * widget restores the live session on remount), the shared `fm_pomodoro` key
 * (so Focus Mode + the ambient chip see it) and the notch mirror.
 *
 * The session ticks from a wall-clock `endTime`, so it stays correct while no
 * component is driving it and Note Mode's `usePomodoroCompletion` fires the
 * chime/notification when it reaches zero.
 *
 * @param {object} opts
 * @param {number} opts.seconds - session length in seconds
 * @param {string} [opts.label] - preset label, e.g. "25 min" (defaults to Nm)
 * @param {'focus'|'break'} [opts.sessionType]
 * @param {'canvas'|'focus'|'note'|'website'} [opts.source] - where it started (stats)
 * @param {boolean} [opts.soundEnabled]
 * @param {boolean} [opts.autoBreak]
 * @param {number} [opts.breakDuration] - break length in minutes
 */
export function startPomodoro({
  seconds,
  label,
  sessionType = SESSION_TYPE.FOCUS,
  source = SOURCE.CANVAS,
  soundEnabled = true,
  autoBreak = false,
  breakDuration = 5,
}) {
  const secs = Math.max(1, Math.round(seconds));
  const endTime = Date.now() + secs * 1000;
  const preset = label || `${Math.round(secs / 60)} min`;
  const phase = sessionType === SESSION_TYPE.BREAK ? PHASE.BREAK : PHASE.TIMER;

  localStorage.setItem(STORAGE_KEYS.pomodoroTimerState('pomodoro'), JSON.stringify({
    phase,
    preset,
    duration: secs,
    remaining: secs,
    running: true,
    sessionType,
    endTime,
    source,
  }));

  localStorage.setItem(STORAGE_KEYS.POMODORO, JSON.stringify({
    running: true,
    remaining: secs,
    endTime,
    total: secs,
    preset,
    sessionType,
    soundEnabled,
    autoBreak,
    breakDuration,
    source,
  }));

  writeNotchPomodoro({
    running: true,
    endTime,
    duration: secs,
    sessionType,
    preset,
    source,
  });
}

/** Fired on `window` when a session started from a website is picked up by this page. */
export const POMODORO_ADOPTED_EVENT = 'um:pomodoro-adopted';

/**
 * Take over a focus session that was started from the notch on a website. The
 * service worker owns it (owner 'sw') until a page of the app writes it into the
 * same localStorage records a canvas or Note Mode session uses, so the widget,
 * Focus Mode and Note Mode all show and complete it. Flipping the mirror owner to
 * 'app' tells the worker's alarm to stand down, so it completes exactly once.
 *
 * @returns {boolean} true when a session was adopted
 */
export function adoptNotchPomodoro(mirror, { soundEnabled = true, autoBreak = false, breakDuration = 5 } = {}) {
  if (!mirror || mirror.running !== true || mirror.owner !== 'sw') return false;
  if (!(mirror.endTime > Date.now())) return false;
  if (readPomodoro()) return false; // this app already has a live session
  const remaining = Math.round((mirror.endTime - Date.now()) / 1000);
  const base = {
    preset: mirror.preset,
    running: true,
    sessionType: SESSION_TYPE.FOCUS,
    endTime: mirror.endTime,
    source: SOURCE.WEBSITE,
    host: mirror.host || '',
  };
  localStorage.setItem(STORAGE_KEYS.pomodoroTimerState('pomodoro'), JSON.stringify({
    ...base, phase: PHASE.TIMER, duration: mirror.duration, remaining,
  }));
  localStorage.setItem(STORAGE_KEYS.POMODORO, JSON.stringify({
    ...base, remaining, total: mirror.duration, soundEnabled, autoBreak, breakDuration,
  }));
  writeNotchPomodoro({ ...mirror, owner: 'app' });
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(POMODORO_ADOPTED_EVENT));
  return true;
}

/**
 * Move sessions the service worker finished (or the notch ended) into history.
 * Records already present (same id) are skipped, so a repeated drain is harmless.
 *
 * @returns {number} how many records were added
 */
export function drainPomodoroInbox(records) {
  if (!Array.isArray(records) || records.length === 0) return 0;
  const known = new Set(loadHistory().map((h) => h.id));
  let added = 0;
  for (const r of records) {
    if (!r || !r.id || known.has(r.id)) continue;
    saveSession(r);
    known.add(r.id);
    added += 1;
  }
  return added;
}

// ─── Time formatting ──────────────────────────────────────────────────────────

export const formatTime = (seconds) => {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
};

/**
 * Reads the current pomodoro state from localStorage (Focus Mode sync key).
 * Returns the state object if a session is running with time remaining,
 * or null otherwise.
 */
export const readPomodoro = () => {
  try {
    const raw = localStorage.getItem('fm_pomodoro');
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s.running) return null;
    // Compute live remaining from the wall-clock endTime (when present) so the
    // Focus Mode panel keeps ticking even though the canvas widget is unmounted
    // and no longer writing updates.
    const remaining = s.endTime != null
      ? Math.min(s.remaining ?? Infinity, Math.ceil((s.endTime - Date.now()) / 1000))
      : s.remaining;
    if (remaining <= 0) return null;
    return { ...s, remaining };
  } catch {
    return null;
  }
};

// ─── Session history ─────────────────────────────────────────────────────────

/**
 * Load the full session history array from localStorage.
 * Returns an array (always: empty array on any error).
 */
export const loadHistory = () => {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/**
 * Save a completed session to history.
 * Auto-trims to MAX_HISTORY entries (oldest first).
 *
 * @param {object} session
 * @param {string} session.id
 * @param {string} session.preset - e.g. "25 min"
 * @param {number} session.duration - seconds
 * @param {number} session.completedAt - Date.now()
 * @param {string} session.note - user's session note
 * @param {'focus'|'break'} session.type
 * @param {boolean} [session.completed] - false when stopped early (default true)
 * @param {number} [session.elapsed] - seconds actually focused, for stopped sessions
 * @param {string} [session.startedFrom] - SOURCE key where it started
 * @param {string} [session.completedFrom] - SOURCE key where it finished or was stopped
 * @param {string} [session.host] - site, for sessions that started on a website
 */
export const saveSession = (session) => {
  try {
    const history = loadHistory();
    history.push(session);
    // Trim oldest if over max
    while (history.length > MAX_HISTORY) history.shift();
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Storage full or unavailable: degrade silently
  }
  // After a completed focus session, tick the review-prompt counter.
  if (session.type === SESSION_TYPE.FOCUS && session.completed !== false) {
    try {
      useReviewPromptStore.getState().recordFocusSession();
    } catch {
      /* ignore */
    }
  }
};

/** The note typed after a session ended, added to its record. */
export const setSessionNote = (id, note) => {
  const history = loadHistory();
  const session = history.find((h) => h.id === id);
  if (!session) return;
  session.note = note;
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch { /* storage full */ }
};

/** The deadline of the session stored under `key`, if it is still running. */
const deadlineOf = (key) => {
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    return stored?.running ? stored.endTime : undefined;
  } catch {
    return undefined;
  }
};

/** The same in every tab, as they all count down to the same deadline. */
export const sessionId = (endTime) => `pomo_${endTime}`;

/**
 * Every open tab counts the same session down and only one may end it: the one
 * that files it first, under an id made from its deadline.
 *
 * @param {string} key - where the running session is stored
 * @returns {'ours'|'done'|'gone'} 'done': another tab ended it.
 *   'gone': it was paused, reset or replaced since it was read.
 */
export function claimEnd(key, endTime, session) {
  const id = sessionId(endTime);
  if (loadHistory().some((h) => h.id === id)) return 'done';
  if (deadlineOf(key) !== endTime) return 'gone';
  saveSession({ ...session, id });
  return 'ours';
}

/**
 * Complete a finished pomodoro/break session from the shared `fm_pomodoro`
 * state. Shared by Focus Mode and Note Mode so a running session completes
 * correctly even when the canvas widget is unmounted: fires the chime +
 * notification, records history, then either auto-starts the break or clears
 * the shared keys (so the canvas widget doesn't re-fire completion on remount).
 *
 * @param {object} prev - the last-known running session state (as returned by
 *   readPomodoro): needs sessionType, preset, total, soundEnabled, autoBreak and
 *   breakDuration. `source` and `host` say where it started.
 * @param {string} [surface] - SOURCE key of the surface completing it ('focus' or
 *   'note'); stats group sessions by where they finished.
 * @returns {object|null} the session that is stored now (the new break, or what
 *   another tab left), else null. Seed the caller's cached copy with this.
 */
export function completePomodoro(prev, surface = SOURCE.CANVAS) {
  const claim = claimEnd(STORAGE_KEYS.POMODORO, prev.endTime, {
    preset: prev.preset || 'Custom',
    duration: prev.total,
    completedAt: Date.now(),
    type: prev.sessionType,
    note: '',
    completed: true,
    startedFrom: prev.source || SOURCE.CANVAS,
    completedFrom: surface,
    host: prev.host || '',
  });
  if (claim !== 'ours') return readPomodoro();

  firePomodoroComplete(prev);

  if (prev.sessionType === SESSION_TYPE.FOCUS && prev.autoBreak) {
    persistBreakTimer({
      breakDuration: prev.breakDuration || 5,
      soundEnabled: prev.soundEnabled,
      source: prev.source || SOURCE.CANVAS,
      host: prev.host || '',
    });
    return readPomodoro();
  }

  localStorage.removeItem(STORAGE_KEYS.POMODORO);
  localStorage.removeItem(STORAGE_KEYS.pomodoroTimerState('pomodoro'));
  writeNotchPomodoro(null);
  return null;
}
