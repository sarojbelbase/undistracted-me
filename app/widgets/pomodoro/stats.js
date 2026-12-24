/**
 * Pomodoro: what the focus history adds up to. Pure, for the expanded view, the
 * one place that shows it. Only focus sessions seen through count as focus time.
 */
import { SESSION_TYPE, SOURCE, SOURCE_ORDER } from './constants';

const DAYS = 7;

const pad = (n) => String(n).padStart(2, '0');
/** The local day of a moment, "2026-03-09". */
export const dayKey = (at) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const dayBefore = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - n);

export const isDone = (session) => session.completed !== false;
const isFocus = (session) => session.type === SESSION_TYPE.FOCUS;
/** Minutes that count: none for a session that was stopped. */
const minutesOf = (session) => (isDone(session) ? (session.duration || 0) / 60 : 0);

/**
 * @param {object[]} history
 * @param {Date} [now]
 * @returns {{ total: number, today: number, week: number, before: number, streak: number, longest: number,
 *   days: { key: string, date: Date, minutes: number }[] }} minutes, whole; `week` is the last 7 days with
 *   today, `before` the 7 days in front of them
 */
export function focusStats(history, now = new Date()) {
  const focus = history.filter(isFocus);
  const byDay = new Map();
  for (const s of focus) {
    if (isDone(s)) byDay.set(dayKey(s.completedAt), (byDay.get(dayKey(s.completedAt)) ?? 0) + minutesOf(s));
  }
  const minutesAgo = (n) => Math.round(byDay.get(dayKey(dayBefore(now, n))) ?? 0);
  const days = Array.from({ length: DAYS }, (_, i) => {
    const date = dayBefore(now, DAYS - 1 - i);
    return { key: dayKey(date), date, minutes: minutesAgo(DAYS - 1 - i) };
  });
  const sum = (from) => Array.from({ length: DAYS }, (_, i) => minutesAgo(from + i)).reduce((a, b) => a + b, 0);

  // A day without focus yet does not end the streak until it is over.
  let streak = 0;
  for (let i = byDay.has(dayKey(now)) ? 0 : 1; byDay.has(dayKey(dayBefore(now, i))); i += 1) streak += 1;

  let longest = 0;
  for (const key of byDay.keys()) {
    const [y, m, d] = key.split('-').map(Number);
    if (byDay.has(dayKey(new Date(y, m - 1, d - 1)))) continue; // counted from its first day
    let run = 1;
    while (byDay.has(dayKey(new Date(y, m - 1, d + run)))) run += 1;
    longest = Math.max(longest, run);
  }

  return { total: focus.length, today: minutesAgo(0), week: sum(0), before: sum(DAYS), streak, longest, days };
}

/** Focus sessions that match, newest first. `day` is a dayKey. */
export function findSessions(history, { query = '', day = null } = {}) {
  const needle = query.trim().toLowerCase();
  return history
    .filter(isFocus)
    .filter((s) => !day || dayKey(s.completedAt) === day)
    .filter((s) => !needle || `${s.note || ''} ${s.preset || ''} ${s.host || ''}`.toLowerCase().includes(needle))
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
}

/** Sessions under the day they ended, in the order they come. */
export function groupByDay(sessions) {
  const groups = new Map();
  for (const s of sessions) {
    const key = dayKey(s.completedAt);
    if (!groups.has(key)) groups.set(key, { key, minutes: 0, sessions: [] });
    const group = groups.get(key);
    group.minutes += minutesOf(s);
    group.sessions.push(s);
  }
  return [...groups.values()].map((g) => ({ ...g, minutes: Math.round(g.minutes) }));
}

/** Where a session was finished, else where it was started. */
export const sessionSource = (s) => {
  const key = s.completedFrom || s.startedFrom;
  return SOURCE_ORDER.includes(key) ? key : SOURCE.LEGACY;
};
