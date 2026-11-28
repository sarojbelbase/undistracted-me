/**
 * Local MCP handler for the "events" tool group.
 *
 * Runs in the service worker (`app/bg.js` context). Reads the `widget_events`
 * mirror (a JSON string written by the page) and returns native (non-GCal)
 * events that are still upcoming. Deliberately avoids importing
 * `app/widgets/events/utils.js`, which pulls dayjs and the Bikram Sambat
 * calendar table into the SW bundle.
 *
 * @since 4.13.0
 */

import { STORAGE_KEYS } from '../../constants/storageKeys';
import { chromeLocal } from './storage';

const UPCOMING_LIMIT = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Local start-of-day epoch ms for a timestamp. */
function startOfDayMs(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Epoch ms of an event's start, or null when it has no usable start. */
function eventStartMs(event) {
  if (event?.startDate && event?.startTime) {
    const ms = new Date(`${event.startDate}T${event.startTime}`).getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (event?.startDate) {
    const ms = new Date(`${event.startDate}T00:00`).getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  return null;
}

/** True for a GCal-only entry that should be excluded from the native list. */
function isGcalEvent(event) {
  return Boolean(event?.calendarId || event?.source === 'gcal' || event?.gcalEventId);
}

/**
 * Filter events to the upcoming native ones: strip GCal, drop past events, cap
 * at 20, sorted by start ascending. `days` optionally bounds the window.
 *
 * @param {Array} events Native event objects `{id,title,startDate,startTime,...}`.
 * @param {number} now Epoch ms.
 * @param {number|null} days Optional lookahead window in days.
 * @returns {Array} Filtered, sorted, capped events.
 * @since 4.13.0
 */
export function filterUpcomingEvents(events, now = Date.now(), days = null) {
  if (!Array.isArray(events)) return [];
  const nowMs = Number(now);
  const horizonMs = typeof days === 'number' && days > 0 ? nowMs + days * DAY_MS : null;

  const out = [];
  for (const event of events) {
    if (!event || typeof event !== 'object' || isGcalEvent(event)) continue;
    const startMs = eventStartMs(event);
    if (startMs == null) continue;
    const isAllDay = !event.startTime;
    const cutoff = isAllDay ? startOfDayMs(nowMs) : nowMs;
    if (startMs < cutoff) continue;
    if (horizonMs != null && startMs >= horizonMs) continue;
    out.push(event);
  }
  out.sort((a, b) => eventStartMs(a) - eventStartMs(b));
  return out.slice(0, UPCOMING_LIMIT);
}

/**
 * `list_upcoming_events`: upcoming native events as a lean shape.
 * @since 4.13.0
 */
export async function listUpcomingEvents(args = {}) {
  const storage = chromeLocal();
  const result = await storage.get(STORAGE_KEYS.EVENTS);
  const raw = result?.[STORAGE_KEYS.EVENTS];
  let events = [];
  if (typeof raw === 'string') {
    try {
      events = JSON.parse(raw);
    } catch {
      events = [];
    }
  } else if (Array.isArray(raw)) {
    events = raw;
  }
  if (!Array.isArray(events)) events = [];

  const days = Number.isFinite(args?.days) && args.days > 0 ? args.days : null;
  const upcoming = filterUpcomingEvents(events, Date.now(), days);
  return upcoming.map((e) => ({
    id: e.id,
    title: e.title,
    startDate: e.startDate,
    startTime: e.startTime,
    endDate: e.endDate,
    endTime: e.endTime,
  }));
}
