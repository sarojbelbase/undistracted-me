/** When each event of the agenda is, how the list is split into days and what its top line says. */
import { toLocalDateStr } from '../../utilities';
import { fmt12 } from './utils';
import { EVENTS_COPY } from './copy';

const COPY = EVENTS_COPY.agenda;
const MINUTE = 60_000;
const DEFAULT_LENGTH = 30 * MINUTE;
export const SOON_MINS = 10;

export const dateOf = (day) => new Date(`${day}T00:00`);

export const addDays = (day, n) => {
  const d = dateOf(day);
  d.setDate(d.getDate() + n);
  return toLocalDateStr(d);
};

const daysBetween = (from, to) => Math.round((dateOf(to) - dateOf(from)) / 86_400_000);

export const keyOf = (event) => `${event._source === 'gcal' ? 'gcal' : 'local'}-${event.id}`;

/** First and last day of an event and the moments it starts and ends. */
export const spanOf = (event, today) => {
  const first = event.startDate || today;
  const allDay = !event.startTime;
  let last = event.endDate && event.endDate > first ? event.endDate : first;
  // Google's end is the day after the last one, and so is an end at midnight.
  if (last > first && ((allDay && event._source === 'gcal') || event.endTime === '00:00')) last = addDays(last, -1);
  const start = new Date(`${first}T${event.startTime || '00:00'}`).getTime();
  let end;
  if (allDay) end = dateOf(addDays(last, 1)).getTime();
  else if (event.endTime) end = new Date(`${event.endDate || first}T${event.endTime}`).getTime();
  else end = start + DEFAULT_LENGTH;
  return { first, last, allDay, start, end, days: daysBetween(first, last) + 1 };
};

export const isOver = (event, now) => spanOf(event, toLocalDateStr(now)).end <= now.getTime();

/** A timed event that runs: how far along it is, from 0 to 1. Otherwise null. */
export const progressOf = (event, now) => {
  const { allDay, start, end } = spanOf(event, toLocalDateStr(now));
  const at = now.getTime();
  if (allDay || at < start || at >= end) return null;
  return (at - start) / (end - start);
};

export const minutesUntil = (event, now) => {
  const { start } = spanOf(event, toLocalDateStr(now));
  return Math.ceil((start - now.getTime()) / MINUTE);
};

/** The next timed event of today that has not started. */
export const nextToday = (events, now) => {
  const today = toLocalDateStr(now);
  let best = null;
  let bestStart = Infinity;
  for (const event of events) {
    const { first, allDay, start } = spanOf(event, today);
    if (first !== today || allDay || event.answer === 'no') continue;
    if (start > now.getTime() && start < bestStart) {
      best = event;
      bestStart = start;
    }
  }
  return best;
};

/** `[{ day, events }]`, whole days first and then by time. `newestFirst` turns the days around. */
export const byDay = (events, today, { newestFirst = false } = {}) => {
  const days = new Map();
  for (const event of events) {
    const span = spanOf(event, today);
    if (!days.has(span.first)) days.set(span.first, []);
    days.get(span.first).push({ event, span });
  }
  return [...days]
    .sort(([a], [b]) => (newestFirst ? b.localeCompare(a) : a.localeCompare(b)))
    .map(([day, list]) => ({
      day,
      events: list
        .sort((a, b) => (b.span.allDay - a.span.allDay) || (a.span.start - b.span.start))
        .map((item) => item.event),
    }));
};

const when = (day, today) => {
  const away = daysBetween(today, day);
  if (away === 1) return COPY.summary.tomorrow;
  const format = away < 7 ? { weekday: 'long' } : { month: 'short', day: 'numeric' };
  return COPY.summary.on(dateOf(day).toLocaleDateString('en-US', format));
};

/**
 * The line over the list. Google stops sending what has ended, so it only
 * counts what is still to come or running.
 */
export const summaryOf = (events, now) => {
  const today = toLocalDateStr(now);
  const open = events
    .filter((event) => event.answer !== 'no')
    .map((event) => ({ event, span: spanOf(event, today) }))
    .filter(({ span }) => span.end > now.getTime());
  const todays = open.filter(({ span }) => span.first <= today);
  if (todays.length === 0) {
    const later = open.map(({ span }) => span.first).sort()[0];
    return [COPY.summary.clear, later && when(later, today)].filter(Boolean).join(', ');
  }
  const next = nextToday(events, now);
  let tail = null;
  if (next) {
    const mins = minutesUntil(next, now);
    tail = mins <= 60 ? COPY.summary.nextIn(COPY.inTime(mins)) : COPY.summary.nextAt(fmt12(next.startTime));
  } else if (todays.some(({ event }) => progressOf(event, now) !== null)) {
    tail = COPY.summary.onNow;
  }
  return [COPY.summary.left(todays.length), tail].filter(Boolean).join(', ');
};
