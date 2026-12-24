/**
 * The panel under a button of the notch: what it holds for each kind.
 *
 * A panel is `{ title, meta?, tool?, body, foot?, tick? }`: nodes, built again when
 * the data it shows changes (`panelKey`). `tick` runs on every render in between.
 * They reach the notch through the kit `k`:
 *   k.snap, k.options, k.site, k.page   what is known now
 *   k.ui                                this panel's own choices, kept while it is open
 *   k.run(msg, { ok, fail })            do something and answer in the panel
 *   k.act(msg)                          the same, when only a failure needs words
 *   k.redraw()                          a choice changed
 */

import {
  TIMING, SESSION, liveFolders, pomodoroOn, budgetLeft, visibleTasks, dueTone, selectionPreview,
  fmtMMSS, fmtClock, fmtWhen, fmtAgo, ALERT_TONE,
} from './notchModel';
import { QUICK_PRESETS } from '../widgets/pomodoro/presets';
import { el, glyph, iconButton, button, link, favicon, hostOf, put, tone, attr } from './notchDom';

const MIN = 60_000;
const MAX_MINUTES = 240;

const ALERT_ICON = {
  watcher: 'BinocularsLine', events: 'CalendarLine', occasion: 'CalendarLine',
  countdown: 'HourglassLine', pomodoro: 'StopwatchLine',
};

/**
 * One line of a panel. With `onClick` or `href` the whole line is the target.
 * `side` is a small button that shows on hover and focus, `extra` one that stays.
 */
function row({ icon, iconTone, lead, title, sub, end, endTone, wrap, onClick, href, side, extra, read }) {
  const text = el('span', wrap ? 'n-t' : 'n-t n-ell', title);
  attr(text, 'data-wrap', wrap && '');
  const kids = [
    lead ?? (icon && el('span', 'n-ico', glyph(icon))),
    el('span', 'n-tx', text, sub && el('span', 'n-s n-ell', sub)),
    end && el('span', 'n-pr-e', end),
  ];
  if (icon) tone(kids[0], iconTone);
  if (end) tone(kids[2], endTone);
  const main = href ? link('n-pr-m', href, ...kids) : el(onClick ? 'button' : 'div', 'n-pr-m', ...kids);
  if (onClick) main.addEventListener('click', onClick);
  const node = el('div', 'n-pr', main, side, extra);
  attr(node, 'data-hit', (href || onClick) && '');
  attr(node, 'data-act', side && '');
  attr(node, 'data-read', read && '');
  return node;
}

/** A choice between a few things, as one small control. */
function choice(cls, label, options, value, onPick) {
  const node = el('div', cls, ...options.map(([id, name]) => {
    const btn = el('button', 'n-ell', name);
    btn.setAttribute('aria-pressed', String(id === value));
    btn.addEventListener('click', () => onPick(id));
    return btn;
  }));
  node.setAttribute('role', 'group');
  node.setAttribute('aria-label', label);
  return node;
}

function progress(share, at) {
  const bar = el('i');
  bar.style.width = `${Math.max(0, Math.min(1, share)) * 100}%`;
  tone(bar, at);
  return { node: el('div', 'n-pg', bar), bar };
}

const space = () => el('span', 'n-sp');
const say = (text) => el('p', 'n-say', text);
const openTab = (k, label = 'Open new tab') => button(label, { kind: 'text', onClick: () => k.act({ type: 'openTab' }) });

/* -- Your things ----------------------------------------------------------- */

function timer(k) {
  const p = k.snap.pomodoro;
  const left = el('p', 'n-big');
  left.setAttribute('role', 'timer');
  const bar = progress(0);
  const total = (p.duration || 0) * 1000;
  const mine = p.owner === 'sw';
  return {
    title: SESSION[p.sessionType] ?? 'Break',
    meta: `Ends ${fmtClock(p.endTime)}`,
    body: [left, bar.node, !mine && say('Stop or change it in the new tab.')],
    foot: [space(), mine
      ? button('End session', {
        kind: 'text danger',
        onClick: () => k.run({ type: 'pomodoro', action: 'stop' }, {
          ok: () => ({ text: 'Session ended.', undo: { msg: { type: 'pomodoro', action: 'resume', id: p.id, endTime: p.endTime }, text: 'The timer goes on.' } }),
          fail: 'Could not end the session.',
        }),
      })
      : openTab(k)],
    tick: ({ now }) => {
      put(left, fmtMMSS(p.endTime - now));
      bar.bar.style.width = `${total ? Math.max(0, Math.min(100, 100 - ((p.endTime - now) / total) * 100)) : 0}%`;
    },
  };
}

function startTimer(k) {
  const start = (secs, label) => k.run({ type: 'pomodoro', action: 'start', seconds: secs, label }, {
    ok: () => null,
    fail: 'Could not start the timer.',
  });
  const input = el('input', 'n-in');
  input.type = 'text';
  input.inputMode = 'numeric';
  input.maxLength = 3;
  input.placeholder = '45';
  input.value = k.ui.mins ?? '';
  input.setAttribute('aria-label', 'Minutes');
  input.addEventListener('input', () => { k.ui.mins = input.value; });
  const own = () => {
    const mins = Number(input.value || input.placeholder);
    if (!Number.isInteger(mins) || mins < 1 || mins > MAX_MINUTES) k.say({ tone: 'bad', text: `Pick 1 to ${MAX_MINUTES} minutes.` });
    else start(mins * 60, `${mins} min`);
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') own(); });
  return {
    title: 'Start focus',
    body: QUICK_PRESETS.map(({ label, secs }) => row({
      icon: 'PlayLine', title: label, end: `Ends ${fmtClock(k.now + secs * 1000)}`, onClick: () => start(secs, label),
    })),
    foot: [el('span', 'n-s', 'Or'), input, el('span', 'n-s', 'min'), space(), button('Start', { kind: 'primary', onClick: own })],
  };
}

function events(k) {
  return {
    title: 'Events',
    body: k.snap.events.map((ev) => {
      const soon = !ev.allDay && ev.startMs - k.now <= TIMING.eventSoonMs;
      const till = ev.endMs && !ev.allDay ? `, until ${fmtClock(ev.endMs)}` : '';
      const join = ev.join && soon ? link('n-btn n-btn--primary', ev.link, 'Join') : null;
      return row({
        icon: 'CalendarLine', iconTone: soon ? 'amber' : null, title: ev.title, sub: fmtWhen(ev, k.now) + till,
        href: join ? null : ev.link, extra: join, end: ev.link && !join ? glyph('ArrowUpRightLine') : null,
      });
    }),
    foot: [space(), openTab(k, 'See all')],
  };
}

function tasks(k) {
  const { pending, overdue } = k.snap.tasks;
  const words = { overdue: ['Overdue', 'rose'], today: ['Today', 'amber'] };
  return {
    title: 'Tasks',
    meta: overdue ? `${overdue} overdue, ${pending} open` : `${pending} open`,
    body: visibleTasks(k.snap, k.options).map((t) => {
      const [end, endTone] = words[dueTone(t.due, k.now)] ?? [];
      const dot = el('span', 'n-tag');
      tone(dot, endTone);
      return row({ lead: dot, title: t.title, wrap: true, end, endTone });
    }),
    foot: [space(), openTab(k, 'See all')],
  };
}

function alerts(k) {
  const feed = k.snap.feed || [];
  const seen = k.snap.feedSeenAt || 0;
  const undo = { msg: { type: 'alerts', action: 'restore', feed }, text: 'They are back.' };
  return {
    title: 'Notifications',
    tool: feed.length > 0 && button('Clear all', {
      kind: 'text',
      onClick: () => k.run({ type: 'alerts', action: 'clear' }, { ok: () => ({ text: 'All cleared.', undo }), fail: 'Could not clear them.' }),
    }),
    body: feed.length === 0 ? [say('Nothing new.')] : feed.map((f) => row({
      icon: ALERT_ICON[f.type] ?? 'BellLine',
      iconTone: f.at > seen ? ALERT_TONE[f.type] || 'accent' : null,
      read: f.at <= seen,
      title: f.title,
      sub: f.message,
      end: fmtAgo(k.now - f.at).replace(' ago', ''),
      onClick: () => k.act({ type: 'alerts', action: 'open', id: f.id }),
      side: iconButton(`Clear ${f.title}`, 'XLine', { onClick: () => k.run({ type: 'alerts', action: 'clear', id: f.id }, { ok: () => false, fail: 'Could not clear it.' }) }),
    })),
  };
}

function budget(k) {
  const { limitMin } = k.snap.budget;
  const { used, left, share, text } = budgetLeft(k.snap.budget);
  return {
    title: 'Time on this site',
    meta: `${used} of ${limitMin} min`,
    body: [
      progress(share, left <= 5 ? 'rose' : null).node,
      say(left ? `${text} today. Then it is blocked.` : 'Time is up for today.'),
    ],
    foot: [space(), button('Block until tomorrow', { kind: 'text', onClick: () => blockFor(k, 'today') })],
  };
}

function bookmarks(k) {
  return {
    title: 'Bookmarks',
    body: k.snap.bookmarks.map((b) => {
      const host = hostOf(b.url);
      return row({ lead: favicon(host, b.title), title: b.title || b.url, sub: b.title && b.title !== b.url ? host : null, href: b.url });
    }),
  };
}

/* -- Tools for this page --------------------------------------------------- */

function save(k) {
  const text = k.sel.trim();
  k.ui.what ??= text ? 'selection' : 'page';
  k.ui.folder ??= null;
  const page = k.ui.what === 'page';
  const folders = liveFolders(k.snap.folders);
  const pick = (key) => (value) => { k.ui[key] = value; k.redraw(); };
  const into = folders.find((f) => f.id === k.ui.folder)?.name ?? 'Pocket';
  const go = () => k.run({
    type: 'save', target: k.ui.what, folderId: k.ui.folder, selectionText: page ? undefined : k.sel,
  }, {
    ok: ({ status, id }) => (status === 'duplicate'
      ? { text: 'Already in your Pocket.' }
      : { text: `Saved to ${into}.`, undo: id && { msg: { type: 'save', action: 'undo', id }, text: 'Removed from your Pocket.' } }),
    fail: 'Could not save it.',
  });
  return {
    title: 'Save to Pocket',
    body: [
      text && choice('n-sg', 'What to save', [['selection', 'Selected text'], ['page', 'This page']], k.ui.what, pick('what')),
      row({
        icon: page ? 'Link45deg' : 'TextLine', wrap: true,
        title: page ? k.page.title || k.site : selectionPreview(text, 120), sub: page ? k.site : null,
      }),
      folders.length > 0 && el('div', 'n-fd', el('span', 'n-s', 'Folder'),
        choice('n-ch', 'Folder', [[null, 'Default'], ...folders.slice(0, 8).map((f) => [f.id, f.name])], k.ui.folder, pick('folder'))),
    ],
    foot: [space(), button('Save', { kind: 'primary', onClick: go })],
  };
}

const watchesHere = (k) => (k.snap.watches || []).filter((w) => w.url === k.page.url);

function watch(k) {
  const [mine, ...more] = watchesHere(k);
  const stop = (id) => k.run({ type: 'watch', action: 'stop', id }, { ok: () => ({ text: 'No longer watching this page.' }), fail: 'Could not stop it.' });
  const outside = (target) => k.run({ type: 'watch', target }, { ok: () => null, fail: 'Could not watch this page.' });
  return {
    title: mine ? 'You watch this page' : 'Watch this page',
    meta: mine && (mine.lastCheckedAt ? `Last look ${fmtAgo(k.now - mine.lastCheckedAt)}` : 'First look soon'),
    body: [
      !mine && row({
        icon: 'FileLine', title: 'Anything new', sub: 'New text on this page',
        onClick: () => k.run({ type: 'watch', target: 'page' }, {
          ok: ({ id }) => ({ text: 'You get an alert when there is something new.', undo: id && { msg: { type: 'watch', action: 'stop', id }, text: 'No longer watching this page.' } }),
          fail: 'Could not watch this page.',
        }),
      }),
      row({ icon: 'CursorLine', title: 'One part of the page', sub: 'You click it on the page', onClick: () => outside('element') }),
      row({ icon: 'TextLine', title: 'A price or a word', sub: 'You choose it in a new tab', onClick: () => outside('choose') }),
    ],
    foot: mine && !more.length ? [space(), button('Stop watching', { kind: 'text danger', onClick: () => stop(mine.id) })] : null,
  };
}

const leave = (k) => button('Leave page', { kind: 'primary', onClick: () => k.act({ type: 'reload' }) });

/** "until 2:50 PM", "until tomorrow" or "until you unblock it in Settings". */
function untilWhen(until, now) {
  if (until == null) return 'until you unblock it in Settings';
  const midnight = new Date(now).setHours(24, 0, 0, 0);
  if (until < midnight - MIN) return `until ${fmtClock(until)}`;
  return until <= midnight + MIN ? 'until tomorrow' : `until ${fmtWhen({ startMs: until }, now)}`;
}

function blockFor(k, time) {
  return k.run({ type: 'block', time }, {
    ok: ({ until }) => ({ text: `Blocked ${untilWhen(until, k.now)}. This page stays open until you leave it.`, foot: () => [space(), leave(k)] }),
    fail: 'Could not block this site.',
  });
}

function block(k) {
  const on = k.snap.block;
  if (on) {
    return {
      title: k.site,
      body: [say(`Blocked ${untilWhen(on.until, k.now)}. This page stays open until you leave it.`)],
      foot: [space(), leave(k)],
    };
  }
  const times = [
    [30, '30 minutes', `Until ${fmtClock(k.now + 30 * MIN)}`],
    [60, '1 hour', `Until ${fmtClock(k.now + 60 * MIN)}`],
    ['today', 'Until tomorrow'],
    ['always', 'Until I unblock it'],
  ];
  return {
    title: `Block ${k.site}`,
    body: times.map(([time, title, end]) => row({ title, end, onClick: () => blockFor(k, time) })),
  };
}

const PANELS = {
  pomodoro: (k) => (pomodoroOn(k.snap) ? timer(k) : startTimer(k)),
  events, tasks, alerts, budget, bookmarks, save, watch, block,
};

export const hasPanel = (kind) => kind in PANELS;
export const buildPanel = (kind, k) => PANELS[kind](k);

/** What a panel shows. While it stays the same the panel is left alone. */
export function panelKey(kind, k) {
  const { pomodoro: p, feed, feedSeenAt, folders, block: on } = k.snap;
  const data = {
    pomodoro: () => pomodoroOn(k.snap) && [p.endTime, p.owner],
    alerts: () => [feed, feedSeenAt],
    save: () => folders,
    watch: () => watchesHere(k),
    block: () => on,
  }[kind]?.() ?? k.snap[kind];
  return JSON.stringify([kind, data, k.ui.what, k.ui.folder, Math.floor(k.now / MIN)]);
}
