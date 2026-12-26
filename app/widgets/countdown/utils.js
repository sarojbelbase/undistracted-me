/**
 * Countdown widget utilities: dual-mode (countdown + since).
 */

import { plural } from '../../constants/copy';
import { COUNTDOWN_COPY } from './copy';
import { humanizeTime } from '../../utilities/humanizeTime';
import { STORAGE_KEYS } from '../../constants/storageKeys';
import { todayStr } from '../../utilities';
import { notifyUser } from '../../utilities/chrome';

export const REPEAT_OPTIONS = ['none', 'weekly', 'monthly', 'yearly'].map((value) => ({
  value,
  label: COUNTDOWN_COPY.form.repeat[value],
}));

/**
 * A date that has passed counts up ("since"), unless it comes around again. A day
 * without a time has passed when the day is over.
 */
export const modeOf = ({ targetDate, targetTime, repeat }, now = Date.now()) => {
  if (repeat && repeat !== 'none') return 'countdown';
  return new Date(`${targetDate}T${targetTime || '23:59:59'}`) < now ? 'since' : 'countdown';
};

/** How far away a date is, whichever way: "12 days", "1 day", "3 hours". */
export const spanTo = (date, now = Date.now()) => {
  const minutes = Math.round(Math.abs(date - now) / 60_000);
  if (minutes < 60) return plural(minutes, 'minute');
  if (minutes < 1440) return plural(Math.round(minutes / 60), 'hour');
  return plural(Math.round(minutes / 1440), 'day');
};

/**
 * Returns the next future occurrence of a countdown.
 * For 'none' repeat, returns the target Date as-is (may be in the past).
 * For repeating countdowns, advances until the next future occurrence.
 */
export const getNextOccurrence = ({ targetDate, targetTime, repeat }) => {
  const base = new Date(`${targetDate}T${targetTime || '00:00'}`);
  if (!repeat || repeat === 'none') return base;

  const now = new Date();
  if (base > now) return base;

  // Anchor the original day-of-month so monthly/yearly repeats don't drift
  // (Jan 31 → Feb must become Feb 28/29, not Mar 3; Feb 29 yearly must clamp
  // to Feb 28 in non-leap years).
  const anchorDay = base.getDate();
  const anchorMonth = base.getMonth();

  let next = new Date(base);
  while (next <= now) {
    if (repeat === 'weekly') {
      next.setDate(next.getDate() + 7);
    } else if (repeat === 'monthly') {
      const y = next.getMonth() === 11 ? next.getFullYear() + 1 : next.getFullYear();
      const m = next.getMonth() === 11 ? 0 : next.getMonth() + 1;
      const lastDay = new Date(y, m + 1, 0).getDate();
      next = new Date(y, m, Math.min(anchorDay, lastDay), next.getHours(), next.getMinutes());
    } else if (repeat === 'yearly') {
      const y = next.getFullYear() + 1;
      const lastDay = new Date(y, anchorMonth + 1, 0).getDate();
      next = new Date(y, anchorMonth, Math.min(anchorDay, lastDay), next.getHours(), next.getMinutes());
    } else {
      break;
    }
  }
  return next;
};

/**
 * Returns { days, hours, minutes, totalSeconds } remaining until a target Date (min 0).
 * Uses Math.ceil so "1 second remaining" still shows as 1 minute, not 0.
 */
export const formatCountdown = (targetDate, nowTs) => {
  const now = nowTs ?? Date.now();
  const diffMs = Math.max(0, targetDate - now);
  const totalSeconds = Math.ceil(diffMs / 1_000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return { days, hours, minutes, totalSeconds };
};

/**
 * Returns time elapsed SINCE a past date.
 * { days, months, years, totalSeconds }: all >= 0.
 */
export const formatSince = (targetDate, nowTs) => {
  const now = nowTs ?? Date.now();
  const diffMs = Math.max(0, now - targetDate);
  const totalSeconds = Math.floor(diffMs / 1_000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const months = Math.floor(days / 30.44); // average month
  const years = Math.floor(days / 365.25); // average year (leap-aware)
  return { days, hours, minutes, months, years, totalSeconds };
};

/**
 * Formats a Date as "Jan 1, 2026".
 */
export const formatTargetDate = (date) => {
  if (!date) return '';
  // Guard against Invalid Date (e.g. a countdown saved with an empty targetDate
  // produces `new Date('T00:00')`), which would otherwise render "Invalid Date".
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

// ─── Humanized display (delegates to unified humanizeTime) ────────────────────

export function formatCountdownPhrase(_d, _h, _m, totalSecs) {
  const targetMs = Date.now() + (totalSecs ?? 0) * 1000;
  return humanizeTime(new Date(targetMs)).full;
}

export function humanizeDuration(days, hours, mins, direction = 'future') {
  const sign = direction === 'past' ? -1 : 1;
  const targetMs = Date.now() + sign * (days * 86400000 + hours * 3600000 + mins * 60000);
  return humanizeTime(new Date(targetMs)).full;
}

// ─── localStorage helpers ────────────────────────────────────────────────────

export const loadCustom = () => {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.COUNTDOWN_EVENTS) || "[]",
    );
    return Array.isArray(saved) ? saved.filter((entry) => entry && typeof entry === "object") : [];
  } catch {
    return [];
  }
};
export const saveCustom = (list) =>
  localStorage.setItem(STORAGE_KEYS.COUNTDOWN_EVENTS, JSON.stringify(list));
export const loadPinned = (id) => {
  try {
    return JSON.parse(
      localStorage.getItem(STORAGE_KEYS.countdownPinned(id)) || "null",
    );
  } catch {
    return null;
  }
};
export const savePinned = (id, p) =>
  localStorage.setItem(STORAGE_KEYS.countdownPinned(id), JSON.stringify(p));

/**
 * Returns the primary countdown widget id from the instances list (the first
 * instance, which uses the bare type name "countdown" as its id). Used by the
 * Events widget to target a countdown face from outside the Countdown widget.
 */
export const findCountdownId = (instances) => {
  const cds = (instances || []).filter((i) => i.type === "countdown");
  if (!cds.length) return null;
  return cds.find((i) => i.id === "countdown")?.id ?? cds[0].id;
};

/**
 * Whether a pinned target matches a candidate entry's identity. Event pins key
 * off `eventId`, custom pins off `id` (mirrors resolveEventTarget /
 * resolveCustomTarget). Shared by useCountdownPin and usePinToCountdown.
 */
export const pinMatches = (pinned, entry) =>
  !!entry &&
  pinned?.type === entry.type &&
  (entry.type === "event"
    ? pinned.eventId === entry.eventId
    : pinned.id === entry.id);

/**
 * All countdown widget instance ids, in the stable order they appear in the
 * instances list. The bare "countdown" id (the first instance added) is always
 * first. Used by the Events widgets to enumerate every countdown face when more
 * than one exists, so pinning can offer a chooser instead of a guess.
 */
export const findCountdownIds = (instances) =>
  (Array.isArray(instances) ? instances : []).filter((i) => i.type === "countdown").map((i) => i.id);

/**
 * The countdown id whose pinned target matches `entry`'s identity, or null when
 * the entry is not pinned to any countdown face. Used to detect a pin that
 * lives on a countdown other than the one the current surface targets.
 */
export const findPinnedCountdownFor = (instances, entry) => {
  const ids = findCountdownIds(instances);
  for (const id of ids) {
    if (pinMatches(loadPinned(id), entry)) return id;
  }
  return null;
};

// ─── Notification helpers ────────────────────────────────────────────────────

const _today = todayStr;
export const wasNotified = (id) => {
  try {
    const map = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.COUNTDOWN_NOTIFIED) || "{}",
    );
    return map[id] === _today();
  } catch {
    return false;
  }
};
export const markNotified = (id) => {
  try {
    const map = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.COUNTDOWN_NOTIFIED) || "{}",
    );
    Object.keys(map).forEach((k) => {
      if (map[k] !== _today()) delete map[k];
    });
    map[id] = _today();
    localStorage.setItem(STORAGE_KEYS.COUNTDOWN_NOTIFIED, JSON.stringify(map));
  } catch { }
};
export const sendNotification = (title, body) =>
  notifyUser(title, body, "COUNTDOWN_DONE");

// ─── Target resolution ───────────────────────────────────────────────────────

export function resolveEventTarget(pinned, allEvents) {
  const ev = allEvents.find((e) => e.id === pinned.eventId);
  if (!ev) return { target: null, shouldClearPin: false };
  const nextDate = new Date(`${ev.startDate}T${ev.startTime || "00:00"}`);
  if (nextDate < new Date(Date.now() - 2 * 60 * 1000)) {
    return { target: null, shouldClearPin: true };
  }
  return {
    target: {
      title: ev.title, nextDate, startTime: ev.startTime, endTime: ev.endTime,
      isEvent: true, isGcal: ev._source === "gcal", id: ev.id, mode: "countdown",
    },
    shouldClearPin: false,
  };
}

export function resolveCustomTarget(pinned, custom) {
  const cd = custom.find((c) => c.id === pinned.id);
  if (!cd) return { target: null, shouldClearPin: false };
  const isSince = cd.mode === "since";
  const nextDate = isSince
    ? new Date(`${cd.targetDate}T${cd.targetTime || "00:00"}`)
    : getNextOccurrence(cd);
  return {
    target: {
      title: cd.title, nextDate, startTime: cd.targetTime,
      isEvent: false, isGcal: false, id: cd.id, repeat: cd.repeat,
      mode: cd.mode || "countdown",
    },
    shouldClearPin: false,
  };
}

/**
 * Resolves a task pin (snapshot `{ type: 'task', id, title, due }`) to a
 * countdown target. The countdown widget has no access to the Tasks source
 * data, so the pin carries its own snapshot of the task's title and due date.
 * A missing/invalid due date clears the pin (there is nothing to count down
 * to); otherwise the target counts down to the due instant.
 */
export function resolveTaskTarget(pinned) {
  const due = pinned?.due;
  const nextDate = due ? new Date(due) : null;
  if (!nextDate || Number.isNaN(nextDate.getTime())) {
    return { target: null, shouldClearPin: true };
  }
  return {
    target: {
      title: pinned.title, nextDate,
      isEvent: false, isGcal: false, id: pinned.id, mode: 'countdown',
    },
    shouldClearPin: false,
  };
}

/**
 * Resolves an occasion pin (snapshot `{ type: 'occasion', id, title, nextDate }`)
 * to a countdown target. Like task pins, occasions are snapshots: the pinning
 * surface computes the next occurrence date and stores it as an ISO string, so
 * the countdown face can render it without the Occasions source data. A
 * missing/invalid nextDate clears the pin.
 */
export function resolveOccasionTarget(pinned) {
  const nextDate = pinned?.nextDate ? new Date(pinned.nextDate) : null;
  if (!nextDate || Number.isNaN(nextDate.getTime())) {
    return { target: null, shouldClearPin: true };
  }
  return {
    target: {
      title: pinned.title, nextDate,
      isEvent: false, isGcal: false, id: pinned.id, mode: 'countdown',
    },
    shouldClearPin: false,
  };
}

export function resolveAutoTarget(upcomingEvents, today, custom) {
  const now = new Date();
  // Prefer next upcoming calendar event
  const nextEv = upcomingEvents.find(
    (e) => new Date(`${e.startDate || today}T${e.startTime || "00:00"}`) > now,
  );
  if (nextEv) {
    return {
      target: {
        title: nextEv.title,
        nextDate: new Date(`${nextEv.startDate}T${nextEv.startTime || "00:00"}`),
        startTime: nextEv.startTime, endTime: nextEv.endTime,
        isEvent: true, isGcal: nextEv._source === "gcal", id: nextEv.id,
        mode: "countdown",
      },
      shouldClearPin: false,
    };
  }
  // Fallback: nearest custom countdown (or "since" countdown)
  const sorted = custom
    .map((cd) => ({
      ...cd,
      _next: cd.mode === "since"
        ? new Date(`${cd.targetDate}T${cd.targetTime || "00:00"}`)
        : getNextOccurrence(cd),
    }))
    .filter((cd) => cd._next > now || cd.mode === "since")
    // Prefer the nearest *future* countdown. "Since" countdowns (past dates)
    // sort last so they only surface when nothing upcoming remains: otherwise
    // their past `_next` would steal the auto-target from a real countdown.
    .sort((a, b) => {
      const aSince = a.mode === "since" ? 1 : 0;
      const bSince = b.mode === "since" ? 1 : 0;
      if (aSince !== bSince) return aSince - bSince;
      return a._next - b._next;
    });
  if (sorted[0]) {
    const cd = sorted[0];
    return {
      target: {
        title: cd.title, nextDate: cd._next, startTime: cd.targetTime,
        isEvent: false, isGcal: false, id: cd.id, repeat: cd.repeat,
        mode: cd.mode || "countdown",
      },
      shouldClearPin: false,
    };
  }
  return { target: null, shouldClearPin: false };
}

export function resolveTarget(pinned, allEvents, upcomingEvents, today, custom) {
  if (pinned?.type === "event") return resolveEventTarget(pinned, allEvents);
  if (pinned?.type === "custom") return resolveCustomTarget(pinned, custom);
  if (pinned?.type === "task") return resolveTaskTarget(pinned);
  if (pinned?.type === "occasion") return resolveOccasionTarget(pinned);
  return resolveAutoTarget(upcomingEvents, today, custom);
}
