/**
 * Profile schedule evaluation: pure date math for profile schedules.
 *
 * A profile's `schedule` names the weekday(s) a window starts on, plus an
 * `HH:MM` start and end. This module answers three questions with plain `Date`
 * math and no side effects:
 *
 *   - `isInSchedule`: is a profile active right now?
 *   - `scheduleWindowEnd`: when does the current window close (for
 *     `blocking.mode === 'until-schedule-ends')?
 *   - `nextScheduleBoundary`: when does any schedule next start or end (the
 *     deadline a manual hold should last until)?
 *
 * Windows are minutes-of-day ranges. A window where `start < end` runs within a
 * single calendar day; a window where `start > end` crosses midnight (the
 * `days` entry names the day the window STARTS on). A `start === end` window is
 * empty and never active.
 *
 * Keep this module pure: no React, no DOM, no storage, no dayjs. The service
 * worker integration (reading profiles, applying the winner, arming timers) is
 * a separate later task.
 *
 * @since 4.11.0
 */

/**
 * Parse an `'HH:MM'` string into minutes-of-day, or `null` when the value is
 * not a string, is malformed, or names an out-of-range time (`24:00`, `12:60`).
 */
function parseMinutes(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  if (hours > 23) return null;
  return hours * 60 + Number(match[2]);
}

/**
 * A `Date` at `minutes` minutes-of-day on the calendar day `offset` days after
 * `date`'s own day. Uses the local-time `Date` constructor so month, year and
 * daylight-saving boundaries roll over correctly.
 */
function atMinutesOn(date, minutes, offset = 0) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + offset,
    hours,
    mins,
    0,
    0,
  );
}

/** Minutes-of-day for `date`, in local time. */
function minutesOf(date) {
  return date.getHours() * 60 + date.getMinutes();
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Epoch ms of the next local midnight, i.e. the end of `now`'s calendar day.
 *
 * Built through the local-time `Date` constructor with `getDate() + 1` so month,
 * year and daylight-saving boundaries roll over correctly. Adding a fixed
 * 24 hours instead would drift by an hour on a DST change day.
 *
 * Used by the "Pause schedules for today" action, which holds auto-switching
 * until the day is over.
 *
 * @param {Date} [now] The reference instant (default: the current time).
 * @returns {number} Epoch ms of the next local midnight.
 * @since 4.11.0
 */
export function endOfToday(now = new Date()) {
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0,
  ).getTime();
}

/**
 * Whether `date`'s time of day falls inside the `[start, end)` window.
 *
 * `start` and `end` are `'HH:MM'` strings, or `null` for "no bound". A null
 * bound (either side), a malformed value, or a `start === end` empty window
 * all return `false`. When `start > end` the window crosses midnight and
 * `minutes >= start || minutes < end` is used.
 *
 * @param {string|null} start `HH:MM` window start.
 * @param {string|null} end `HH:MM` window end.
 * @param {Date} date The instant to test.
 * @returns {boolean} True when the time of day is inside the window.
 * @since 4.11.0
 */
export function timeInRange(start, end, date) {
  const startMin = parseMinutes(start);
  const endMin = parseMinutes(end);
  if (startMin === null || endMin === null) return false;
  if (startMin === endMin) return false;

  const minutes = minutesOf(date);
  if (startMin < endMin) {
    return minutes >= startMin && minutes < endMin;
  }
  // Overnight window (start > end): crosses midnight.
  return minutes >= startMin || minutes < endMin;
}

/**
 * Whether `date` falls inside an enabled schedule's active window, including
 * day-of-week membership.
 *
 * Requires `schedule.enabled === true` and non-null `start`/`end`. For a normal
 * window (`start < end`), active when `date.getDay()` is in `schedule.days` and
 * the time of day is within `[start, end)`. For an overnight window
 * (`start > end`), active when either the current day is in `days` and the time
 * is at or after `start`, or the previous day (`(getDay() + 6) % 7`) is in
 * `days` and the time is before `end`. So `schedule.days` always names the day
 * the window STARTS on.
 *
 * @param {{ enabled?: boolean, days?: number[], start?: string|null, end?: string|null }} schedule
 *   A normalized `ProfileDef.schedule`.
 * @param {Date} date The instant to test.
 * @returns {boolean} True when the schedule is active at `date`.
 * @since 4.11.0
 */
export function isInSchedule(schedule, date) {
  if (!schedule || schedule.enabled !== true) return false;
  const startMin = parseMinutes(schedule.start);
  const endMin = parseMinutes(schedule.end);
  if (startMin === null || endMin === null) return false;
  if (startMin === endMin) return false;

  const days = Array.isArray(schedule.days) ? schedule.days : [];
  const day = date.getDay();
  const minutes = minutesOf(date);

  if (startMin < endMin) {
    return days.includes(day) && minutes >= startMin && minutes < endMin;
  }

  // Overnight window: active on the start day after `start`, or the following
  // morning before `end`.
  const prevDay = (day + 6) % 7;
  return (
    (days.includes(day) && minutes >= startMin) ||
    (days.includes(prevDay) && minutes < endMin)
  );
}

/**
 * The end timestamp (epoch ms) of the window `date` currently falls inside, or
 * `null` when `date` is not in a window.
 *
 * For a normal window the end is today at `end`. For an overnight window the
 * end lands on the next calendar day when `date` is on the start day (at or
 * after `start`), and on `date`'s own day when `date` is the morning tail
 * (before `end`).
 *
 * @param {{ enabled?: boolean, days?: number[], start?: string|null, end?: string|null }} schedule
 *   A normalized `ProfileDef.schedule`.
 * @param {Date} date The instant to test.
 * @returns {number|null} Epoch ms of the window end, or `null` when inactive.
 * @since 4.11.0
 */
export function scheduleWindowEnd(schedule, date) {
  if (!schedule || schedule.enabled !== true) return null;
  const startMin = parseMinutes(schedule.start);
  const endMin = parseMinutes(schedule.end);
  if (startMin === null || endMin === null) return null;
  if (startMin === endMin) return null;

  const days = Array.isArray(schedule.days) ? schedule.days : [];
  const day = date.getDay();
  const minutes = minutesOf(date);

  if (startMin < endMin) {
    if (!days.includes(day)) return null;
    if (minutes < startMin || minutes >= endMin) return null;
    return atMinutesOn(date, endMin).getTime();
  }

  // Overnight window.
  const prevDay = (day + 6) % 7;
  if (days.includes(day) && minutes >= startMin) {
    // Started today, ends tomorrow morning.
    return atMinutesOn(date, endMin, 1).getTime();
  }
  if (days.includes(prevDay) && minutes < endMin) {
    // Started yesterday, ends this morning.
    return atMinutesOn(date, endMin).getTime();
  }
  return null;
}

/**
 * The earliest strictly-future start OR end of any enabled schedule across all
 * profiles, or `null` when no profile has an enabled schedule.
 *
 * Used by the caller to decide how long a manual hold should last: while held,
 * the active profile should not auto-switch until this boundary passes.
 *
 * @param {Array<{ schedule?: { enabled?: boolean, days?: number[], start?: string|null, end?: string|null } }>} profiles
 *   Normalized `ProfileDef`s to scan.
 * @param {Date} date The reference instant.
 * @returns {number|null} Epoch ms of the next boundary, or `null`.
 * @since 4.11.0
 */
export function nextScheduleBoundary(profiles, date) {
  let soonest = null;

  for (const profile of profiles ?? []) {
    const schedule = profile?.schedule;
    if (!schedule || schedule.enabled !== true) continue;
    const startMin = parseMinutes(schedule.start);
    const endMin = parseMinutes(schedule.end);
    if (startMin === null || endMin === null) continue;
    if (startMin === endMin) continue;

    const days = Array.isArray(schedule.days) ? schedule.days : [];
    if (days.length === 0) continue;

    const startDays = new Set(days);
    const endDays =
      startMin < endMin
        ? startDays
        : new Set(days.map((d) => (d + 1) % 7));

    const start = nextTimeOnDays(date, startMin, startDays);
    const end = nextTimeOnDays(date, endMin, endDays);
    for (const candidate of [start, end]) {
      if (candidate !== null && (soonest === null || candidate < soonest)) {
        soonest = candidate;
      }
    }
  }

  return soonest;
}

/**
 * The next strictly-future time at `minutes` on a calendar day whose weekday is
 * in `daySet`, scanning at most 8 days ahead (a full week plus the current day,
 * which is enough to find the next occurrence even right after one passed).
 */
function nextTimeOnDays(date, minutes, daySet) {
  const now = date.getTime();
  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = atMinutesOn(date, minutes, offset);
    if (daySet.has(candidate.getDay()) && candidate.getTime() > now) {
      return candidate.getTime();
    }
  }
  return null;
}

/**
 * Evaluate which profile a schedule should make active at `date`.
 *
 * When `holdUntilTs` is a finite number and `date` is before it, returns
 * `{ winnerId: null, held: true, reason: 'hold' }` (a manual hold overrides the
 * schedule). Otherwise the winner is the profile with the smallest `order`
 * whose `isInSchedule` is true, returning `{ winnerId: id, held: false,
 * reason: 'schedule' }`; when none match, `{ winnerId: null, held: false,
 * reason: 'none' }` so the caller falls back to the Default profile.
 *
 * @param {Array<{ id: string, order: number, schedule: object }>} profiles
 *   Normalized `ProfileDef`s to evaluate.
 * @param {Date} date The instant to evaluate at.
 * @param {number} [holdUntilTs] Epoch ms until which a manual hold suppresses
 *   schedule switching.
 * @returns {{ winnerId: string|null, held: boolean, reason: 'hold'|'schedule'|'none' }}
 * @since 4.11.0
 */
export function evaluateSchedule(profiles, date, holdUntilTs) {
  if (
    typeof holdUntilTs === 'number' &&
    Number.isFinite(holdUntilTs) &&
    date.getTime() < holdUntilTs
  ) {
    return { winnerId: null, held: true, reason: 'hold' };
  }

  let winner = null;
  for (const profile of profiles ?? []) {
    if (!profile || !isInSchedule(profile.schedule, date)) continue;
    if (winner === null || profile.order < winner.order) winner = profile;
  }

  if (winner) {
    return { winnerId: winner.id, held: false, reason: 'schedule' };
  }
  return { winnerId: null, held: false, reason: 'none' };
}

/**
 * Resolve a schedule evaluation into the target active profile id and whether
 * a switch is required.
 *
 * Pure, so the service worker's activation decision (P3-02c) is unit-testable
 * without the MV3 runtime: a held evaluation suppresses switching entirely
 * (`held: true`, no target); otherwise the target is the winner, or `defaultId`
 * when nothing is in schedule (revert to Default). `changed` is true only when
 * the target differs from `currentId`, so an already-active profile is a no-op.
 *
 * @param {{ winnerId: string|null, held: boolean }} evaluation Result of
 *   `evaluateSchedule`.
 * @param {string} currentId The currently active profile id.
 * @param {string} defaultId The built-in Default profile id.
 * @returns {{ held: boolean, targetId: string|null, changed: boolean }}
 * @since 4.11.0
 */
export function resolveScheduleTarget(evaluation, currentId, defaultId) {
  if (evaluation?.held) return { held: true, targetId: null, changed: false };
  const targetId = evaluation?.winnerId ?? defaultId;
  return { held: false, targetId, changed: targetId !== currentId };
}

/**
 * Decide how the service worker should handle a schedule evaluation when the
 * active profile was turned on by an earlier schedule start.
 *
 * `prompt` is true only when no schedule matches now (`reason === 'none'`), the
 * active profile is not the Default profile (`currentId !== defaultId`), and
 * that active profile is the one the SW last auto-activated
 * (`activatedId === currentId`). That is the "the scheduled window just closed"
 * case, which should ask the user instead of silently reverting.
 *
 * `stale` is true when the activation flag names a profile other than the one
 * currently active (the user switched manually since the start), in which case
 * the caller should drop the flag without prompting.
 *
 * `winnerId` is accepted for parity with `resolveScheduleTarget` but is
 * redundant with `reason`; the decision keys on `reason` alone.
 *
 * @param {{ reason: 'hold'|'schedule'|'none', winnerId: string|null, currentId: string, defaultId: string, activatedId: string|null }} input
 * @returns {{ prompt: boolean, stale: boolean }}
 * @since 4.11.0
 */
export function shouldPromptScheduleEnd({ reason, winnerId, currentId, defaultId, activatedId }) {
  void winnerId;
  const activeId = activatedId ?? null;
  const stale = activeId !== null && activeId !== currentId;
  const prompt =
    reason === 'none' && currentId !== defaultId && activeId === currentId;
  return { prompt, stale };
}
