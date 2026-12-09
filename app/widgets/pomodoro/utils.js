import { MAX_HISTORY, HISTORY_STORAGE_KEY, SESSION_TYPE, PHASE, SOURCE, SOURCE_ORDER } from './constants';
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
      ? Math.round((s.endTime - Date.now()) / 1000)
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
 * @returns {object|null} the freshly-started break state (via readPomodoro), or
 *   null after the keys are cleared. Seed the caller's cached copy with this.
 */
export function completePomodoro(prev, surface = SOURCE.CANVAS) {
  firePomodoroComplete(prev);

  saveSession({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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

// ─── Stats helpers ───────────────────────────────────────────────────────────

/** Count consecutive days (going backward from today) with at least one focus session. */
export const getStreak = (history) => {
  if (!history.length) return 0;
  const focusSessions = history.filter((s) => s.type === SESSION_TYPE.FOCUS && s.completed !== false);
  if (!focusSessions.length) return 0;

  // Build a Set of YYYY-MM-DD strings that have at least one focus session
  const days = new Set(
    focusSessions.map((s) => {
      const d = new Date(s.completedAt);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })
  );

  let streak = 0;
  const now = new Date();
  // Check today, then go backward
  for (let i = 0; i < 365; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (days.has(key)) {
      streak++;
    } else if (i === 0) {
      // Today doesn't have a session yet: that's fine, check from yesterday
      continue;
    } else {
      break;
    }
  }
  return streak;
};

/** Total focus minutes completed today. */
export const getTodayMinutes = (history) => {
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return history
    .filter((s) => {
      if (s.type !== SESSION_TYPE.FOCUS || s.completed === false) return false;
      const d = new Date(s.completedAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return key === todayKey;
    })
    .reduce((sum, s) => sum + s.duration, 0) / 60;
};

/**
 * Weekly focus minutes: last 7 days (including today).
 * Returns array of { day: 'Mon'|'Tue'|..., minutes: number } for CSS bar chart.
 */
export const getWeeklyStats = (history) => {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const result = [];
  const now = new Date();

  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const minutes = history
      .filter((s) => {
        if (s.type !== SESSION_TYPE.FOCUS || s.completed === false) return false;
        const sd = new Date(s.completedAt);
        const sk = `${sd.getFullYear()}-${String(sd.getMonth() + 1).padStart(2, '0')}-${String(sd.getDate()).padStart(2, '0')}`;
        return sk === key;
      })
      .reduce((sum, s) => sum + s.duration, 0) / 60;

    result.push({ day: dayNames[d.getDay()], minutes: Math.round(minutes) });
  }

  return result;
};

// ─── Where sessions finished ─────────────────────────────────────────────────

/**
 * The SOURCE a session counts under: where it finished, else where it started.
 * Sessions saved before tracking carry neither and count as `legacy`.
 */
export const sessionSource = (s) => {
  const key = s.completedFrom || s.startedFrom;
  return SOURCE_ORDER.includes(key) ? key : SOURCE.LEGACY;
};

/** Focus sessions only: breaks are not part of the stats. */
const focusOnly = (history) => history.filter((s) => s.type === SESSION_TYPE.FOCUS);

/**
 * Per-source tallies for the expanded view's rail and breakdown bar.
 * Returns an object keyed by SOURCE with `{ total, completed, stopped, minutes }`;
 * `minutes` counts only completed sessions.
 */
export const statsBySource = (history) => {
  const out = {};
  for (const key of SOURCE_ORDER) out[key] = { total: 0, completed: 0, stopped: 0, minutes: 0 };
  for (const s of focusOnly(history)) {
    const row = out[sessionSource(s)];
    row.total += 1;
    if (s.completed === false) {
      row.stopped += 1;
    } else {
      row.completed += 1;
      row.minutes += (s.duration || 0) / 60;
    }
  }
  return out;
};

/** Share of focus sessions that ran to the end, 0 to 1 (0 when there are none). */
export const completionRate = (history) => {
  const all = focusOnly(history);
  if (!all.length) return 0;
  return all.filter((s) => s.completed !== false).length / all.length;
};

/**
 * Filter focus sessions for the list, newest first.
 * @param {{ source?: string|null, status?: 'all'|'completed'|'stopped', query?: string }} f
 */
export const filterSessions = (history, { source = null, status = 'all', query = '' } = {}) => {
  const needle = query.trim().toLowerCase();
  return focusOnly(history)
    .filter((s) => (source ? sessionSource(s) === source : true))
    .filter((s) => (status === 'completed' ? s.completed !== false : status === 'stopped' ? s.completed === false : true))
    .filter((s) => (needle ? `${s.note || ''} ${s.preset || ''} ${s.host || ''}`.toLowerCase().includes(needle) : true))
    .sort((a, b) => b.completedAt - a.completedAt);
};
