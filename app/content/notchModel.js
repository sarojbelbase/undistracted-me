/**
 * notchModel.js
 *
 * Pure model for the Notch strip: constants, module registry, option specs and
 * the formatting, packing and priority functions. Ported verbatim from section
 * 1 of the Notch 5.3.0 reference (`notch.jsx`).
 *
 * This file has zero dependencies and no DOM access. The vanilla content script
 * and the Preact settings tab both import it, so it is the single source of
 * truth for module widths, option defaults and live priority.
 */

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

/** Timing contract. These numbers are the feel. Do not tune them casually. */
export const TIMING = {
  openDelay: 120, // hover intent: ignore fly-bys
  closeDelay: 260, // forgiving exit
  peekMs: 4200, // how long an alert stays in the tab
  tipDelay: 80, // tooltips feel instant but not twitchy
  eventSoonMs: 15 * MIN, // an event becomes live this far ahead
  countdownLiveMs: 10 * MIN,
};

/** Geometry contract (px). One row is the default; a tray row is opt-in. */
export const LAYOUT = {
  rowH: { cozy: 52, compact: 44 },
  tools: 44, // pin and settings column at the end of row 1
  moreChip: 40, // the "+N" tray toggle
  pad: 4,
  maxWidth: 880, // the strip never grows wider than this
  margin: 32, // keep this much page visible around the strip
  liveH: 28,
  // Collapsed: a thin rounded bar (6px) with no content. The live tab widens it.
  rest: { h: [56, 6], v: [6, 44] }, // [w, h] for top/bottom and left/right
};

const ACTION_KEYS = ['save', 'watch', 'hide'];

/**
 * Modules. Each module is one segment in the row. `w` is the segment width in
 * px (a number, or a function of the module options) so the row can be packed
 * without measuring the DOM. Modules with nothing to show take no width, so an
 * enabled module costs nothing until it has content.
 */
export const MODULE_REGISTRY = {
  pomodoro: { label: 'Focus timer', hint: 'Start a session or watch the one running', icon: 'StopwatchFill', w: (_o, snap) => (snap && !(snap.pomodoro && snap.pomodoro.endTime > snap.now) ? 132 : 168) },
  events: { label: 'Events', hint: 'What is next and what starts soon', icon: 'CalendarEventFill', w: (o) => (optionValue(o, 'events', 'count') === 2 ? 208 : 156) },
  tasks: { label: 'Tasks', hint: 'Overdue and due first', icon: 'CheckCircleFill', w: (o) => (optionValue(o, 'tasks', 'count') === 2 ? 200 : 148) },
  alerts: { label: 'Recent alerts', hint: 'Your last few notifications', icon: 'BellFill', w: (o) => (optionValue(o, 'alerts', 'count') === 2 ? 212 : 168) },
  media: { label: 'Now playing', hint: 'Controls for audio or video in another tab', icon: 'PlayFill', w: 236 },
  budget: { label: 'Time on this site', hint: 'Only on sites with a daily limit', icon: null, w: 148 },
  date: { label: 'Date', hint: 'Nepali and English date', icon: null, w: 128 },
  weather: { label: 'Weather', hint: 'Current conditions', icon: 'CloudSunFill', w: 108 },
  topSites: { label: 'Top sites', hint: 'Your most visited sites', icon: null, w: (o) => 24 + 28 * optionValue(o, 'topSites', 'count') },
  bookmarks: { label: 'Bookmarks', hint: 'Your latest saved pages', icon: null, w: (o) => (optionValue(o, 'bookmarks', 'count') === 2 ? 188 : 168) },
  actions: { label: 'Quick actions', hint: 'Save, watch or hide on this site', icon: null, w: (o) => 16 + 38 * ACTION_KEYS.filter((k) => optionValue(o, 'actions', k)).length },
  countdown: { label: 'Countdown', hint: 'Your nearest countdown', icon: null, w: 140 },
  rain: { label: 'Rain sound', hint: 'Play or pause ambient rain on this page', icon: 'RainNoise', w: 112 },
};

/** Default order. Self-hiding modules are on; bookmarks and countdown are opt-in. */
// `rain` is available (Settings > Notch) but not on by default: the default row is already full.
export const DEFAULT_MODULES = [
  'pomodoro', 'events', 'tasks', 'alerts', 'media', 'budget', 'actions', 'topSites', 'date', 'weather',
];

export const DEFAULT_BEHAVIOR = { trigger: 'hover', alerts: 'peek', density: 'cozy', liveInTab: true, edgeLight: true };

/**
 * Compact option defaults the content script needs at render time. The full
 * option specs (labels, choices) live in `notchOptions.js` so the settings-only
 * metadata never ships in the content script bundle.
 */
export const OPTION_DEFAULTS = {
  pomodoro: { start: true },
  topSites: { count: 3 },
  tasks: { count: 1, dueOnly: false },
  events: { count: 1 },
  bookmarks: { count: 2 },
  alerts: { count: 1 },
  date: { format: 'both' },
  actions: { save: true, watch: true, hide: true },
};

export function optionValue(options, id, key) {
  const v = options?.[id]?.[key];
  return v === undefined ? OPTION_DEFAULTS[id]?.[key] : v;
}

/** Width of a segment. `snap` is optional: the focus timer is narrower while idle. */
export const segWidth = (id, options, snap) => {
  const w = MODULE_REGISTRY[id].w;
  return typeof w === 'function' ? w(options, snap) : w;
};

export const pad2 = (n) => String(n).padStart(2, '0');

export function fmtMMSS(ms) {
  const total = Math.max(0, Math.ceil(ms / SEC));
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

export function fmtIn(ms) {
  if (ms <= 30 * SEC) return 'Starting now';
  const m = Math.ceil(ms / MIN);
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `in ${h} h ${r} min` : `in ${h} h`;
}

export function fmtClock(ms) {
  const d = new Date(ms);
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${pad2(d.getMinutes())} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function fmtAgo(ms) {
  const m = Math.floor(ms / MIN);
  if (m < 1) return 'now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`;
}

const dayKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

/** Event time label: "Now", "in 12 min", "3:30 PM" or "Tue 9:00 AM". */
export function fmtWhen(ev, now) {
  const end = ev.endMs ?? ev.startMs + 15 * MIN;
  if (now >= ev.startMs && now < end) return 'Now';
  const until = ev.startMs - now;
  if (until <= HOUR) return fmtIn(until);
  if (dayKey(ev.startMs) === dayKey(now)) return fmtClock(ev.startMs);
  const wd = new Date(ev.startMs).toLocaleDateString('en-US', { weekday: 'short' });
  return `${wd} ${fmtClock(ev.startMs)}`;
}

/** Task due tone from the date part only (Google due dates are UTC midnight). */
export function dueTone(due, now) {
  if (!due) return 'none';
  const d = String(due).slice(0, 10);
  const t = dayKey(now);
  if (d < t) return 'overdue';
  if (d === t) return 'today';
  return 'later';
}

export function countUnread(feed = [], seenAt = 0) {
  return feed.filter((f) => f.at > seenAt).length;
}

export const ALERT_TONE = {
  events: 'amber',
  occasion: 'amber',
  countdown: 'amber',
  pomodoro: 'accent',
  lookaway: 'emerald',
  watcher: 'sky',
  subscriptions: 'rose',
};

/**
 * Focus protection. While a focus session runs only events and the timer may
 * peek. Everything else becomes a dot so deep work is never interrupted.
 */
export function isPeekAllowed(snap, item, now) {
  const p = snap.pomodoro;
  const focusing = p && p.endTime > now && p.sessionType === 'focus';
  if (!focusing) return true;
  return item.type === 'events' || item.type === 'pomodoro';
}

/**
 * The single most important live thing, shown in the tab and as the edge light.
 * Order of importance:
 *   alert peek > focus timer > event within 15 min or in progress >
 *   countdown within 10 min > overdue tasks (quiet: edge light only).
 * Returns the winner plus `extra`, how many other live things exist.
 * `progress` (0 to 1) drives the length of the edge light for timers.
 */
export function resolveLive(snap, now, peek) {
  const list = [];

  if (peek) {
    list.push({ kind: 'alert', tone: ALERT_TONE[peek.type] || 'accent', pulse: 'steady', title: peek.title, sub: peek.message, progress: null });
  }

  const p = snap.pomodoro;
  if (p && p.endTime > now) {
    const total = (p.duration || 1) * SEC;
    list.push({
      kind: 'pomodoro',
      tone: p.sessionType === 'focus' ? 'accent' : 'emerald',
      pulse: 'steady',
      title: fmtMMSS(p.endTime - now),
      sub: p.sessionType === 'focus' ? 'Focus' : p.sessionType === 'longBreak' ? 'Long break' : 'Break',
      progress: Math.min(1, Math.max(0, 1 - (p.endTime - now) / total)),
    });
  }

  for (const ev of snap.events || []) {
    const end = ev.endMs ?? ev.startMs + 15 * MIN;
    if (now < end && ev.startMs - now <= TIMING.eventSoonMs) {
      list.push({ kind: 'event', tone: 'amber', pulse: 'breath', title: ev.title, sub: fmtWhen(ev, now), progress: null });
      break;
    }
  }

  const c = snap.countdown;
  if (c && c.targetMs > now && c.targetMs - now <= TIMING.countdownLiveMs) {
    list.push({ kind: 'countdown', tone: 'amber', pulse: 'steady', title: c.title, sub: fmtIn(c.targetMs - now), progress: null });
  }

  if ((snap.tasks?.overdue || 0) > 0) {
    list.push({ kind: 'overdue', tone: 'rose', pulse: 'steady', title: `${snap.tasks.overdue} overdue`, sub: snap.tasks.top?.[0]?.title || '', progress: null, quiet: true });
  }

  if (!list.length) return { kind: 'none', tone: 'none', pulse: 'none', title: '', sub: '', progress: null, extra: 0 };
  return { ...list[0], extra: list.length - 1 };
}

/** Tasks that pass the "only due and overdue" filter, in mirror order. */
export function visibleTasks(snap, options) {
  const dueOnly = optionValue(options, 'tasks', 'dueOnly');
  return (snap.tasks?.top || []).filter((t) => !dueOnly || ['overdue', 'today'].includes(dueTone(t.due, snap.now)));
}

/**
 * Pocket folders for the notch's save menu: live (not soft-deleted), in the
 * user's own order, reduced to what the menu needs. Pure so it is testable.
 */
export function liveFolders(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter((f) => f && f.id && f.name && !f.deletedAt)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((f) => ({ id: String(f.id), name: String(f.name) }));
}

/** One-line preview of a text selection for the save menu: collapsed spaces, capped length. */
export function selectionPreview(text, max = 30) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/** Which modules have something to show right now. */
export function hasContent(id, snap, options, host) {
  switch (id) {
    case 'pomodoro':
      // Idle shows the start button (opt out in settings); running always shows.
      return (!!snap.pomodoro && snap.pomodoro.endTime > snap.now) || !!optionValue(options, 'pomodoro', 'start');
    case 'rain':
      return true;
    case 'events':
      return (snap.events || []).length > 0;
    case 'tasks':
      return (snap.tasks?.pending || 0) > 0 && visibleTasks(snap, options).length > 0;
    case 'alerts':
      // New things only: unread, or the newest is under 10 minutes old.
      return (snap.feed || []).length > 0 && (snap.feed.some((f) => f.at > (snap.feedSeenAt || 0)) || snap.now - snap.feed[0].at < 10 * MIN);
    case 'media':
      return !!snap.media?.title;
    case 'budget':
      return !!snap.budget && snap.budget.host === host && snap.budget.limitMin > 0;
    case 'date':
      return !!snap.date;
    case 'weather':
      return !!snap.weather;
    case 'topSites':
      return (snap.topSites || []).some((s) => s.host !== host);
    case 'bookmarks':
      return (snap.bookmarks || []).length > 0;
    case 'actions':
      return ACTION_KEYS.some((k) => optionValue(options, 'actions', k));
    case 'countdown':
      return !!snap.countdown && snap.countdown.targetMs > snap.now;
    default:
      return false;
  }
}

/**
 * Pack the ordered modules into rows without touching the DOM.
 *
 * Row 1 is the strip. It also holds the tools column and, when anything
 * overflows, the "+N" chip. Rows after the first are the tray, shown only on
 * request. A module never splits across rows and a row always takes at least
 * one module. `contentFn` lets settings pack as if every module had content.
 *
 * Returns { rows, width, overflow, fit } where `fit` is how many modules sit
 * in row 1 (settings uses it to mark where "More" starts).
 */
export function packRows(ids, snap, options, host, budget, contentFn = hasContent, density = 'cozy') {
  const visible = ids.filter((id) => MODULE_REGISTRY[id] && contentFn(id, snap, options, host));
  const avail = budget - LAYOUT.pad * 2;

  const run = (reserve) => {
    const rows = [[]];
    let used = LAYOUT.tools + reserve;
    for (const id of visible) {
      const w = segWidth(id, options, snap);
      const cur = rows[rows.length - 1];
      if (cur.length && used + w > avail) {
        rows.push([id]);
        used = w;
      } else {
        cur.push(id);
        used += w;
      }
    }
    return rows;
  };

  let rows = run(0);
  if (rows.length > 1) rows = run(LAYOUT.moreChip);

  const rowWidth = (row, i) =>
    LAYOUT.pad * 2 + row.reduce((s, id) => s + segWidth(id, options, snap), 0) + (i === 0 ? LAYOUT.tools + (rows.length > 1 ? LAYOUT.moreChip : 0) : 0);
  const width = Math.max(...rows.map(rowWidth), 220);
  const overflow = rows.slice(1).reduce((n, r) => n + r.length, 0);
  return { rows, width, overflow, fit: rows[0].length, rowH: LAYOUT.rowH[density] };
}
