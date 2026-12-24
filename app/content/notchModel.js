/**
 * notchModel.js
 *
 * Pure model for the Notch strip: constants, module registry, option specs and
 * the formatting, packing and priority functions. Ported verbatim from section
 * 1 of the Notch 5.3.0 reference (`notch.jsx`).
 *
 * This file depends only on constants/notch (the values a new tab needs without
 * the model) and has no DOM access. The vanilla content script and the Preact
 * settings tab both import it, so it is the single source of truth for module
 * widths, option defaults and live priority.
 */

import { DEFAULT_MODULES, DEFAULT_BEHAVIOR, EVENT_MS, BREAK_SECS, BREAK_STALE_MS, breakLeft } from '../constants/notch';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Timing contract. These numbers are the feel. Do not tune them casually. */
export const TIMING = {
  openDelay: 120, // hover intent: ignore fly-bys
  closeDelay: 260, // forgiving exit
  peekMs: 4200, // how long an alert stays in the tab
  tipDelay: 80, // tooltips feel instant but not twitchy
  eventSoonMs: 15 * MIN, // an event reads as "soon" this far ahead
  holdMs: 4000, // an answer ("Saved") stays this long after the pointer left
  byeMs: 6000, // how long a hidden notch offers its undo
};

/**
 * Geometry contract (px), on a grid of 4. The strip has three groups: the page
 * tools, your things and the window controls. `packRows` adds up exactly what the
 * stylesheet in notchView.js draws.
 */
export const LAYOUT = {
  rowH: { cozy: 48, compact: 40 },
  btn: { cozy: 32, compact: 28 }, // icon buttons
  pad: 8, // the strip's sides
  gap: 4, // between neighbours of one group
  div: 17, // a divider between two groups, with its air
  more: 36, // the "+N" tray toggle
  controls: 3, // pin, hide and settings
  maxWidth: 880, // the strip never grows wider than this
  margin: 32, // keep this much page visible around the strip
  minW: 260, // the narrowest strip
  tab: 28, // a peeked alert
  slim: 48, // the one-row views: the Look Away break and a hidden notch
  breakW: 392,
  pop: 280, // the panel under a button
  // Collapsed: a thin rounded bar with no content. A peeked alert widens it.
  rest: { h: [56, 6], v: [6, 44] }, // [w, h] for top/bottom and left/right
};

/** The page tools, in the order they are drawn. Each can be turned off in Settings. */
export const TOOLS = ['save', 'watch', 'block'];

/**
 * Items. Each one is a segment in the row, except `actions`: those are the page
 * tools, which always lead the strip. `w` is the typical width, for Settings. With
 * live data a width follows from the text (`segWidth`), so rows are packed without
 * measuring the DOM. An item with nothing to show takes no width.
 *
 * Names and hints are settings words (components/settings/copy/notch.js), so the
 * content script does not ship them to every site.
 */
export const MODULE_REGISTRY = {
  pomodoro: { w: 128, max: 136 },
  events: { w: 144, max: 192 },
  tasks: { w: 144, max: 192 },
  alerts: { w: 192, max: 216 },
  media: { w: 224, max: 248 },
  budget: { w: 144, max: 160 },
  date: { w: 112, max: 136 },
  weather: { w: 128, max: 176 },
  topSites: { w: 104, max: 212 },
  bookmarks: { w: 120, max: 128 },
  actions: { w: 104, max: 104 },
  countdown: { w: 128, max: 192 },
  rain: { w: 120, max: 200 },
};

export { DEFAULT_MODULES, DEFAULT_BEHAVIOR };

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
  alerts: { count: 1 },
  date: { format: 'both' },
  actions: { save: true, watch: true, block: true },
};

export function optionValue(options, id, key) {
  const v = options?.[id]?.[key];
  return v === undefined ? OPTION_DEFAULTS[id]?.[key] : v;
}

/** The page tools that are on. */
export const toolsOn = (options) => TOOLS.filter((key) => optionValue(options, 'actions', key));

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
  if (h >= 48) return `in ${Math.round(m / 60 / 24)} days`;
  const r = m % 60;
  return r && h < 24 ? `in ${h} h ${r} min` : `in ${h} h`;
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

const daysApart = (ms, now) =>
  Math.round((new Date(ms).setHours(12, 0, 0, 0) - new Date(now).setHours(12, 0, 0, 0)) / DAY);

/** Event time label: "Now", "in 12 min", "3:30 PM", "Tomorrow 9:00 AM", "Tue 9:00 AM" or "Jan 12". */
export function fmtWhen(ev, now) {
  const end = ev.endMs ?? ev.startMs + EVENT_MS;
  const apart = daysApart(ev.startMs, now);
  if (!ev.allDay) {
    if (now >= ev.startMs && now < end) return 'Now';
    const until = ev.startMs - now;
    if (until <= HOUR) return fmtIn(until);
    if (apart === 0) return fmtClock(ev.startMs);
  } else if (apart <= 0) return 'Today';
  const day = apart === 1
    ? 'Tomorrow'
    : new Date(ev.startMs).toLocaleDateString('en-US', apart < 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' });
  return ev.allDay || apart >= 7 ? day : `${day} ${fmtClock(ev.startMs)}`;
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
 * Look Away break. It lasts this long once it is on screen. The service worker
 * sets `lookaway_due` when a break is owed; the first tab that shows it stamps
 * `lookaway_shown_at`, so every tab counts down the same minute.
 */
export { BREAK_SECS, BREAK_STALE_MS, breakLeft };
export const BREAK_SNOOZE_MINS = 10;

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

/** Which items have something to show right now. The page tools are not one of them. */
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
    case 'countdown':
      return !!snap.countdown && snap.countdown.targetMs > snap.now;
    default:
      return false;
  }
}

/** The icon of the weather, by its WMO code. */
export function weatherIcon({ code, isDay } = {}) {
  if (code === 0) return isDay === false ? 'MoonLine' : 'SunLine';
  if (code === 1 || code === 2) return isDay === false ? 'CloudLine' : 'CloudSunLine';
  if (code >= 95) return 'CloudLightningLine';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'CloudSnowLine';
  if (code >= 51) return 'CloudRainLine';
  return code == null ? 'CloudSunLine' : 'CloudLine';
}

const RAIN_SAYS = { playing: 'Playing', loading: 'Loading', offline: 'No internet', site: 'Blocked by this site', error: 'Could not load' };

const capital = (text) => String(text || '').replace(/^./, (c) => c.toUpperCase());
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What is left of today's time on this site, as a sentence and a share. */
export function budgetLeft({ usedMs, limitMin }) {
  const used = Math.min(limitMin, Math.round(usedMs / MIN));
  const left = limitMin - used;
  return { used, left, share: used / limitMin, text: left ? `${left} min left` : 'Time is up' };
}

export const SESSION = { focus: 'Focus', longBreak: 'Long break', break: 'Break' };
export const pomodoroOn = (snap) => !!snap.pomodoro && snap.pomodoro.endTime > snap.now;

/**
 * What an item says: its title, the line under it and the tone of its icon. With
 * two entries asked for, `lines` holds a title and a short note for each instead.
 */
export function segText(id, snap, options = {}) {
  const { now } = snap;
  const count = optionValue(options, id, 'count');
  const pair = (list, one) => (count === 2 && list.length > 1 ? { lines: list.slice(0, 2).map(one) } : null);
  switch (id) {
    case 'pomodoro': {
      if (!pomodoroOn(snap)) return { title: 'Focus', sub: 'Start a timer' };
      return { title: fmtMMSS(snap.pomodoro.endTime - now), sub: SESSION[snap.pomodoro.sessionType] ?? 'Break', tone: 'accent', digits: true };
    }
    case 'events': {
      const one = (ev) => ({ title: ev.title, sub: fmtWhen(ev, now), tone: !ev.allDay && ev.startMs - now <= TIMING.eventSoonMs ? 'amber' : null });
      const [first] = snap.events;
      return pair(snap.events, one) ?? one(first);
    }
    case 'tasks': {
      const list = visibleTasks(snap, options);
      const one = (t) => {
        const tone = dueTone(t.due, now);
        return { title: t.title, sub: { overdue: 'Overdue', today: 'Today' }[tone] ?? '', tone: { overdue: 'rose', today: 'amber' }[tone] ?? null };
      };
      const { pending, overdue } = snap.tasks;
      return pair(list, one) ?? { ...one(list[0]), sub: overdue ? `${overdue} overdue` : `${pending} open` };
    }
    case 'alerts': {
      const one = (f) => ({ title: f.title, sub: fmtAgo(now - f.at), tone: ALERT_TONE[f.type] || 'accent' });
      const [first] = snap.feed;
      if (!first) return { title: 'Notifications', sub: 'Nothing new' };
      return pair(snap.feed, one) ?? { ...one(first), sub: first.message || fmtAgo(now - first.at) };
    }
    case 'media':
      return { title: snap.media.title, sub: snap.media.artist };
    case 'budget': {
      const b = budgetLeft(snap.budget);
      return { title: b.text, sub: `of ${snap.budget.limitMin} min here`, tone: b.left <= 5 ? 'rose' : null };
    }
    case 'date': {
      const format = optionValue(options, 'date', 'format');
      const { ne, en } = snap.date;
      return format === 'both' ? { title: ne, sub: en } : { title: format === 'en' ? en : ne };
    }
    case 'weather':
      return { title: `${Math.round(snap.weather.temperature)}°`, sub: capital(snap.weather.description).replace(' · ', ' with ') };
    case 'countdown':
      return { title: snap.countdown.title, sub: fmtIn(snap.countdown.targetMs - now) };
    case 'bookmarks':
      return { title: 'Bookmarks', sub: plural(snap.bookmarks.length, 'page') };
    case 'rain':
      return { title: 'Rain', sub: RAIN_SAYS[snap.rain] ?? 'Off', tone: snap.rain === 'playing' ? 'accent' : null };
    default:
      return { title: '' };
  }
}

/** A close guess at the width of a text, in px. No font is measured: a wrong guess ends in "…". */
export function textWidth(text, size = 13) {
  let em = 0;
  for (const c of String(text ?? '')) {
    if (/[ijl.,:;'|!I]/.test(c)) em += 0.28;
    else if (/[ftr()\s-]/.test(c)) em += 0.36;
    else if (/[mwMW@%]/.test(c)) em += 0.88;
    else if (/[A-Z&]/.test(c)) em += 0.68;
    else em += c > '\u2e80' ? 1 : 0.57;
  }
  return em * size;
}

/** Width of an item: from its text when the data is known, else the typical one. */
export function segWidth(id, options, snap, density = 'cozy') {
  const { w, max } = MODULE_REGISTRY[id];
  if (id === 'topSites') {
    const n = optionValue(options, 'topSites', 'count');
    const shown = snap?.now ? Math.min(n, (snap.topSites || []).filter((s) => s.host !== snap.host).length) : n;
    return shown * LAYOUT.btn[density] + (shown - 1) * LAYOUT.gap;
  }
  if (!snap?.now) return w;
  const t = segText(id, snap, options);
  // 8 + icon 16 + 8 at the front and 8 at the end; the player adds its buttons.
  const around = { date: 16, media: 40 + 3 * 28 }[id] ?? 40;
  const text = t.lines
    ? Math.max(...t.lines.map((l) => textWidth(l.title, 12.5) + (l.sub ? 8 + textWidth(l.sub, 12) : 0)))
    : Math.max(textWidth(t.title, 13.5), textWidth(t.sub, 12));
  return Math.min(max + (t.lines ? 24 : 0), Math.ceil((around + text) / 8) * 8);
}

/**
 * Pack the ordered items into rows without touching the DOM.
 *
 * Row 1 is the strip: the page tools first, then what fits of your things, the
 * "+N" button when some do not and the window controls at the far end. Rows after
 * the first are the tray, shown on request. The tools and the controls never move
 * into the tray, so on a narrow page row 1 can be left with nothing else.
 * `contentFn` lets settings pack as if every item had content. `held` keeps a width
 * from shrinking while the strip is open.
 *
 * Returns { rows, tools, width, overflow, fit, rowH } where `fit` is how many items
 * sit in row 1 (settings uses it to mark where "More" starts).
 */
export function packRows(ids, snap, options, host, budget, contentFn = hasContent, density = 'cozy', held = null) {
  const visible = ids.filter((id) => id !== 'actions' && MODULE_REGISTRY[id] && contentFn(id, snap, options, host));
  const tools = ids.includes('actions') ? toolsOn(options) : [];
  const { pad, gap, div, more, controls } = LAYOUT;
  const group = (n) => (n ? n * LAYOUT.btn[density] + (n - 1) * gap : 0);
  const fixed = pad * 2 + (tools.length ? group(tools.length) + div : 0) + group(controls);
  const width = (id) => Math.max(held?.get(id) ?? 0, segWidth(id, options, { ...snap, host }, density));

  const run = (reserve) => {
    const rows = [[]];
    let used = fixed + div + reserve;
    for (const id of visible) {
      const w = width(id);
      const cur = rows[rows.length - 1];
      const next = used + (cur.length ? gap : 0) + w;
      if (next > budget && (cur.length || rows.length === 1)) {
        rows.push([id]);
        used = pad * 2 + w;
      } else {
        cur.push(id);
        used = next;
      }
    }
    return { rows, used };
  };

  let { rows } = run(0);
  if (rows.length > 1) ({ rows } = run(more + gap));

  const sum = (row) => row.reduce((n, id) => n + width(id), 0) + Math.max(0, row.length - 1) * gap;
  const chip = rows.length > 1 ? more + (rows[0].length ? gap : 0) : 0;
  const things = sum(rows[0]) + chip;
  const first = fixed + (things ? things + div : 0);
  const total = Math.max(first, ...rows.slice(1).map((row) => pad * 2 + sum(row)));
  const overflow = rows.slice(1).reduce((n, r) => n + r.length, 0);
  return { rows, tools, width: Math.min(budget, total), overflow, fit: rows[0].length, rowH: LAYOUT.rowH[density] };
}
