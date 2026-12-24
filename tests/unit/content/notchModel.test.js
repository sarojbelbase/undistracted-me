/**
 * Unit tests for app/content/notchModel.js.
 *
 * The model is the pure core of the Notch strip: geometry, item widths, what an
 * item says and how rows are packed. It has no DOM access,
 * so these tests exercise it directly with an injected clock.
 */

import { describe, it, expect } from 'vitest';
import {
  TIMING,
  LAYOUT,
  MODULE_REGISTRY,
  DEFAULT_MODULES,
  DEFAULT_BEHAVIOR,
  optionValue,
  segWidth,
  segText,
  textWidth,
  toolsOn,
  weatherIcon,
  budgetLeft,
  liveFolders,
  selectionPreview,
  pad2,
  fmtMMSS,
  fmtIn,
  fmtClock,
  fmtAgo,
  fmtWhen,
  dueTone,
  countUnread,
  ALERT_TONE,
  isPeekAllowed,
  BREAK_SECS,
  BREAK_STALE_MS,
  breakLeft,
  visibleTasks,
  hasContent,
  packRows,
} from '../../../app/content/notchModel';
import { MODULE_IDS, MODULE_OPTIONS, TRANSIENT, moreFrom } from '../../../app/content/notchOptions';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

// Local noon so dayKey and fmtClock are timezone stable.
const NOW = new Date(2026, 11, 3, 12, 0, 0).getTime();

/** A snapshot with every module empty. Individual tests add what they need. */
const snap = (overrides = {}) => ({
  now: NOW,
  pomodoro: null,
  tasks: { pending: 0, dueSoon: 0, overdue: 0, top: [] },
  events: [],
  feed: [],
  feedSeenAt: 0,
  media: null,
  budget: null,
  countdown: null,
  date: null,
  weather: null,
  topSites: [],
  bookmarks: [],
  ...overrides,
});

const runningFocus = () => ({
  endTime: NOW + 10 * MIN,
  duration: 1500,
  sessionType: 'focus',
});

const eventSoon = () => ({
  id: 'e1',
  title: 'Design review',
  startMs: NOW + 5 * MIN,
  endMs: null,
});

const overdueTasks = () => ({
  pending: 5,
  dueSoon: 1,
  overdue: 2,
  top: [{ id: 't1', title: 'Ship the plan', due: null }],
});

/** Snapshot whose persistent modules all have content, for packing tests. */
const contentSnap = () =>
  snap({
    events: [
      { id: 'e1', title: 'Design review', startMs: NOW + 20 * MIN, endMs: null },
    ],
    tasks: {
      pending: 5,
      dueSoon: 1,
      overdue: 1,
      top: [{ id: 't1', title: 'Ship the plan', due: null }],
    },
    topSites: [{ host: 'other.com', name: 'Other' }],
    date: { ne: 'Mangsir 17', en: 'December 3' },
    weather: { temperature: 18, description: 'Clear' },
  });

describe('constants', () => {
  it('exposes the timing contract', () => {
    expect(TIMING.openDelay).toBe(120);
    expect(TIMING.closeDelay).toBe(260);
    expect(TIMING.peekMs).toBe(4200);
    expect(TIMING.tipDelay).toBe(80);
    expect(TIMING.eventSoonMs).toBe(15 * MIN);
  });

  it('keeps to a grid of 4 and to buttons of at least 28px', () => {
    const { rowH, btn, pad, gap, more, tab, slim } = LAYOUT;
    expect(rowH).toEqual({ cozy: 48, compact: 40 });
    expect(btn).toEqual({ cozy: 32, compact: 28 });
    for (const px of [...Object.values(rowH), ...Object.values(btn), pad, gap, more, tab, slim]) expect(px % 4).toBe(0);
    expect(LAYOUT.maxWidth).toBe(880);
    expect(LAYOUT.minW).toBe(260);
    expect(LAYOUT.rest).toEqual({ h: [56, 6], v: [6, 44] });
  });

  it('keeps the default module order', () => {
    expect(DEFAULT_MODULES).toEqual([
      'actions',
      'pomodoro',
      'events',
      'tasks',
      'alerts',
      'media',
      'budget',
      'topSites',
      'date',
      'weather',
    ]);
  });

  it('keeps the default behavior flags', () => {
    expect(DEFAULT_BEHAVIOR).toEqual({
      trigger: 'hover',
      alerts: 'peek',
      density: 'cozy',
    });
  });

  it('lists every registry id in MODULE_IDS', () => {
    expect(MODULE_IDS).toEqual(Object.keys(MODULE_REGISTRY));
    expect(MODULE_IDS).toHaveLength(13);
    expect(MODULE_IDS).toContain('countdown');
  });

  it('lists the transient modules', () => {
    expect(TRANSIENT).toEqual([
      'alerts',
      'media',
      'budget',
      'countdown',
    ]);
  });

  it('maps alert types to tones', () => {
    expect(ALERT_TONE).toEqual({
      events: 'amber',
      occasion: 'amber',
      countdown: 'amber',
      pomodoro: 'accent',
      lookaway: 'emerald',
      watcher: 'sky',
      subscriptions: 'rose',
    });
  });
});

describe('MODULE_OPTIONS and optionValue', () => {
  it('returns the declared default when no override is set', () => {
    expect(optionValue({}, 'events', 'count')).toBe(1);
    expect(optionValue({}, 'topSites', 'count')).toBe(3);
    expect(optionValue({}, 'tasks', 'dueOnly')).toBe(false);
    expect(optionValue({}, 'date', 'format')).toBe('both');
    expect(optionValue({}, 'actions', 'block')).toBe(true);
  });

  it('returns an explicit override, including a falsy one', () => {
    expect(optionValue({ events: { count: 2 } }, 'events', 'count')).toBe(2);
    expect(optionValue({ tasks: { dueOnly: true } }, 'tasks', 'dueOnly')).toBe(
      true,
    );
    expect(optionValue({ actions: { save: false } }, 'actions', 'save')).toBe(
      false,
    );
    expect(optionValue({ topSites: { count: 6 } }, 'topSites', 'count')).toBe(6);
  });

  it('returns undefined for an unknown module or key', () => {
    expect(optionValue({}, 'unknown', 'count')).toBeUndefined();
    expect(optionValue({}, 'events', 'nope')).toBeUndefined();
    expect(optionValue(undefined, 'events', 'count')).toBe(1);
  });

  it('caps each module at three controls', () => {
    for (const specs of Object.values(MODULE_OPTIONS)) {
      expect(specs.length).toBeLessThanOrEqual(3);
    }
  });
});

describe('liveFolders / selectionPreview', () => {
  it('keeps live folders in the user order', () => {
    const raw = [
      { id: 'b', name: 'Later', order: 2 },
      { id: 'x', name: 'Gone', order: 0, deletedAt: 1 },
      { id: 'a', name: 'Reading', order: 1 },
      { name: 'No id', order: 3 },
    ];
    expect(liveFolders(raw)).toEqual([
      { id: 'a', name: 'Reading' },
      { id: 'b', name: 'Later' },
    ]);
    expect(liveFolders(undefined)).toEqual([]);
  });

  it('collapses and caps a selection preview', () => {
    expect(selectionPreview('  two\n\n words  ')).toBe('two words');
    expect(selectionPreview('')).toBe('');
    expect(selectionPreview('x'.repeat(40), 10)).toHaveLength(10);
    expect(selectionPreview('x'.repeat(40), 10).endsWith('…')).toBe(true);
  });
});

describe('segWidth', () => {
  it('uses the typical width without live data, as Settings does', () => {
    for (const id of MODULE_IDS.filter((m) => m !== 'topSites')) expect(segWidth(id, {}), id).toBe(MODULE_REGISTRY[id].w);
  });

  it('follows the text, in steps of 8 and never wider than its cap', () => {
    const task = (title) => snap({ tasks: { pending: 1, overdue: 0, top: [{ id: 't', title, due: null }] } });
    const short = segWidth('tasks', {}, task('Call Asha'));
    const long = segWidth('tasks', {}, task('Rewrite the onboarding emails for every language we ship'));
    expect(short % 8).toBe(0);
    expect(short).toBeLessThan(long);
    expect(long).toBe(MODULE_REGISTRY.tasks.max);
  });

  it('gives one button to each top site, without the site you are on', () => {
    expect(segWidth('topSites', {})).toBe(3 * 32 + 2 * 4);
    expect(segWidth('topSites', { topSites: { count: 6 } }, undefined, 'compact')).toBe(6 * 28 + 5 * 4);
    const two = snap({ host: 'a.com', topSites: [{ host: 'a.com' }, { host: 'b.com' }, { host: 'c.com' }] });
    expect(segWidth('topSites', {}, two)).toBe(2 * 32 + 4);
  });

  it('counts wide letters as wider than narrow ones', () => {
    expect(textWidth('WWWW')).toBeGreaterThan(textWidth('iiii') * 2);
    expect(textWidth('')).toBe(0);
  });
});

describe('segText', () => {
  it('offers the timer while idle and counts down while it runs', () => {
    expect(segText('pomodoro', snap())).toMatchObject({ title: 'Focus', sub: 'Start a timer' });
    expect(segText('pomodoro', snap({ pomodoro: runningFocus() }))).toMatchObject({ title: '10:00', sub: 'Focus', tone: 'accent' });
    expect(segText('pomodoro', snap({ pomodoro: { ...runningFocus(), sessionType: 'longBreak' } })).sub).toBe('Long break');
  });

  it('says what is overdue before what is open', () => {
    expect(segText('tasks', snap({ tasks: overdueTasks() })).sub).toBe('2 overdue');
    expect(segText('tasks', snap({ tasks: { ...overdueTasks(), overdue: 0 } })).sub).toBe('5 open');
  });

  it('shows two short lines when two are asked for and there are two', () => {
    const events = [eventSoon(), { ...eventSoon(), id: 'e2', title: 'Lunch', startMs: NOW + 3 * HOUR }];
    const two = { events: { count: 2 } };
    expect(segText('events', snap({ events }), two).lines.map((l) => l.title)).toEqual(['Design review', 'Lunch']);
    expect(segText('events', snap({ events: [events[0]] }), two).title).toBe('Design review');
  });

  it('says why the rain is silent', () => {
    const says = (rain) => segText('rain', snap({ rain })).sub;
    expect([says('idle'), says('playing'), says('offline'), says('site')]).toEqual(['Off', 'Playing', 'No internet', 'Blocked by this site']);
  });

  it('writes the weather as words', () => {
    expect(segText('weather', snap({ weather: { temperature: -11.6, description: 'thunderstorm · hail' } })))
      .toMatchObject({ title: '-12°', sub: 'Thunderstorm with hail' });
  });
});

describe('weatherIcon and budgetLeft', () => {
  it('picks the icon from the weather code and the time of day', () => {
    expect(weatherIcon({ code: 0, isDay: true })).toBe('SunLine');
    expect(weatherIcon({ code: 0, isDay: false })).toBe('MoonLine');
    expect(weatherIcon({ code: 3 })).toBe('CloudLine');
    expect(weatherIcon({ code: 61 })).toBe('CloudRainLine');
    expect(weatherIcon({ code: 86 })).toBe('CloudSnowLine');
    expect(weatherIcon({ code: 95 })).toBe('CloudLightningLine');
  });

  it('never says there is less than nothing left', () => {
    expect(budgetLeft({ usedMs: 21 * MIN, limitMin: 30 })).toEqual({ used: 21, left: 9, share: 0.7, text: '9 min left' });
    expect(budgetLeft({ usedMs: 90 * MIN, limitMin: 30 })).toMatchObject({ used: 30, left: 0, text: 'Time is up' });
  });
});

describe('pad2, fmtMMSS and fmtClock', () => {
  it('pads to two digits', () => {
    expect(pad2(0)).toBe('00');
    expect(pad2(7)).toBe('07');
    expect(pad2(59)).toBe('59');
    expect(pad2(120)).toBe('120');
  });

  it('formats a countdown as minutes and seconds', () => {
    expect(fmtMMSS(90 * SEC)).toBe('01:30');
    expect(fmtMMSS(61 * SEC)).toBe('01:01');
    expect(fmtMMSS(74 * MIN)).toBe('74:00');
  });

  it('never shows a negative countdown', () => {
    expect(fmtMMSS(0)).toBe('00:00');
    expect(fmtMMSS(-5000)).toBe('00:00');
  });

  it('formats a 12-hour clock time', () => {
    expect(fmtClock(new Date(2026, 11, 3, 0, 5).getTime())).toBe('12:05 AM');
    expect(fmtClock(new Date(2026, 11, 3, 9, 0).getTime())).toBe('9:00 AM');
    expect(fmtClock(new Date(2026, 11, 3, 13, 7).getTime())).toBe('1:07 PM');
    expect(fmtClock(new Date(2026, 11, 3, 12, 0).getTime())).toBe('12:00 PM');
  });
});

describe('fmtIn', () => {
  it('says Starting now at or under 30 seconds', () => {
    expect(fmtIn(30 * SEC)).toBe('Starting now');
    expect(fmtIn(1)).toBe('Starting now');
    expect(fmtIn(0)).toBe('Starting now');
    expect(fmtIn(-5 * MIN)).toBe('Starting now');
  });

  it('formats minutes under an hour', () => {
    expect(fmtIn(31 * SEC)).toBe('in 1 min');
    expect(fmtIn(9 * MIN)).toBe('in 9 min');
    expect(fmtIn(59 * MIN)).toBe('in 59 min');
  });

  it('formats whole and mixed hours', () => {
    expect(fmtIn(60 * MIN)).toBe('in 1 h');
    expect(fmtIn(61 * MIN)).toBe('in 1 h 1 min');
    expect(fmtIn(2 * HOUR + 10 * MIN)).toBe('in 2 h 10 min');
  });

  it('counts days once it is more than two', () => {
    expect(fmtIn(47 * HOUR)).toBe('in 47 h');
    expect(fmtIn(12 * 24 * HOUR)).toBe('in 12 days');
  });

  it('rounds up partial minutes', () => {
    expect(fmtIn(30 * SEC + 1)).toBe('in 1 min');
    expect(fmtIn(90 * SEC)).toBe('in 2 min');
  });
});

describe('fmtAgo', () => {
  it('formats recent and older gaps', () => {
    expect(fmtAgo(30 * SEC)).toBe('now');
    expect(fmtAgo(59 * SEC)).toBe('now');
    expect(fmtAgo(5 * MIN)).toBe('5 min ago');
    expect(fmtAgo(59 * MIN)).toBe('59 min ago');
    expect(fmtAgo(2 * HOUR)).toBe('2 h ago');
    expect(fmtAgo(23 * HOUR)).toBe('23 h ago');
    expect(fmtAgo(2 * 24 * HOUR)).toBe('2 d ago');
  });
});

describe('fmtWhen', () => {
  it('says Now while an event is in progress', () => {
    expect(
      fmtWhen({ startMs: NOW - 5 * MIN, endMs: NOW + 10 * MIN }, NOW),
    ).toBe('Now');
  });

  it('assumes a 15 minute event when endMs is unknown', () => {
    expect(fmtWhen({ startMs: NOW - 5 * MIN, endMs: null }, NOW)).toBe('Now');
    expect(fmtWhen({ startMs: NOW - 16 * MIN, endMs: null }, NOW)).not.toBe(
      'Now',
    );
  });

  it('says in X min within the next hour', () => {
    expect(fmtWhen({ startMs: NOW + 9 * MIN, endMs: null }, NOW)).toBe(
      'in 9 min',
    );
    expect(fmtWhen({ startMs: NOW + 30 * SEC, endMs: null }, NOW)).toBe(
      'Starting now',
    );
    expect(fmtWhen({ startMs: NOW + 60 * MIN, endMs: null }, NOW)).toBe(
      'in 1 h',
    );
  });

  it('shows a clock time later the same day', () => {
    expect(
      fmtWhen({ startMs: new Date(2026, 11, 3, 15, 0).getTime(), endMs: null }, NOW),
    ).toBe('3:00 PM');
  });

  it('says tomorrow, and the date once a weekday is not enough', () => {
    const at = (day) => ({ startMs: new Date(2026, 11, day, 9, 0).getTime(), endMs: null });
    expect(fmtWhen(at(4), NOW)).toBe('Tomorrow 9:00 AM');
    expect(fmtWhen(at(20), NOW)).toBe('Dec 20');
  });

  it('gives a whole day no clock time', () => {
    const day = (n) => ({ allDay: true, startMs: new Date(2026, 11, n).getTime(), endMs: null });
    expect(fmtWhen(day(3), NOW)).toBe('Today');
    expect(fmtWhen(day(4), NOW)).toBe('Tomorrow');
    expect(fmtWhen(day(6), NOW)).toBe('Sun');
  });

  it('shows the weekday and time on a future day', () => {
    expect(
      fmtWhen({ startMs: new Date(2026, 11, 9, 9, 0).getTime(), endMs: null }, NOW),
    ).toBe('Wed 9:00 AM');
  });
});

describe('dueTone', () => {
  it('returns none when there is no due date', () => {
    expect(dueTone(null, NOW)).toBe('none');
    expect(dueTone(undefined, NOW)).toBe('none');
    expect(dueTone('', NOW)).toBe('none');
  });

  it('compares the date part only', () => {
    expect(dueTone('2026-12-01T00:00:00.000Z', NOW)).toBe('overdue');
    expect(dueTone('2026-12-03T00:00:00.000Z', NOW)).toBe('today');
    expect(dueTone('2026-12-10T00:00:00.000Z', NOW)).toBe('later');
  });
});

describe('countUnread', () => {
  it('counts feed items newer than the seen timestamp', () => {
    const feed = [{ at: 10 }, { at: 5 }, { at: 1 }];
    expect(countUnread(feed, 5)).toBe(1);
    expect(countUnread(feed, 0)).toBe(3);
    expect(countUnread(feed, 99)).toBe(0);
  });

  it('defaults to an empty feed and a zero timestamp', () => {
    expect(countUnread()).toBe(0);
    expect(countUnread([{ at: 1 }])).toBe(1);
  });
});

describe('isPeekAllowed', () => {
  it('allows everything when no focus session runs', () => {
    const s = snap({ pomodoro: null });
    expect(isPeekAllowed(s, { type: 'watcher' }, NOW)).toBe(true);
    expect(
      isPeekAllowed(
        snap({ pomodoro: { ...runningFocus(), sessionType: 'break' } }),
        { type: 'watcher' },
        NOW,
      ),
    ).toBe(true);
    expect(
      isPeekAllowed(
        snap({ pomodoro: { ...runningFocus(), endTime: NOW - 1 } }),
        { type: 'watcher' },
        NOW,
      ),
    ).toBe(true);
  });

  it('allows only events and the timer during a focus session', () => {
    const s = snap({ pomodoro: runningFocus() });
    expect(isPeekAllowed(s, { type: 'events' }, NOW)).toBe(true);
    expect(isPeekAllowed(s, { type: 'pomodoro' }, NOW)).toBe(true);
    expect(isPeekAllowed(s, { type: 'watcher' }, NOW)).toBe(false);
    expect(isPeekAllowed(s, { type: 'lookaway' }, NOW)).toBe(false);
  });
});

describe('Look Away break', () => {
  it('lasts a minute and goes stale after twenty', () => {
    expect(BREAK_SECS).toBe(60);
    expect(BREAK_STALE_MS).toBe(20 * MIN);
  });

  it('counts the seconds left from when it first showed', () => {
    expect(breakLeft(NOW, NOW)).toBe(60);
    expect(breakLeft(NOW, NOW + 15_000)).toBe(45);
    expect(breakLeft(NOW, NOW + 59_900)).toBe(1);
  });

  it('never goes below zero', () => {
    expect(breakLeft(NOW, NOW + 60_000)).toBe(0);
    expect(breakLeft(NOW, NOW + 10 * MIN)).toBe(0);
  });
});

describe('visibleTasks', () => {
  const tasks = {
    pending: 3,
    dueSoon: 1,
    overdue: 1,
    top: [
      { id: 'a', title: 'Overdue', due: '2026-12-01T00:00:00.000Z' },
      { id: 'b', title: 'Today', due: '2026-12-03T00:00:00.000Z' },
      { id: 'c', title: 'Later', due: '2026-12-20T00:00:00.000Z' },
      { id: 'd', title: 'No due', due: null },
    ],
  };

  it('returns every top task by default', () => {
    expect(visibleTasks(snap({ tasks }), {}).map((t) => t.id)).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
  });

  it('drops tasks without a due date under dueOnly', () => {
    expect(
      visibleTasks(snap({ tasks }), { tasks: { dueOnly: true } }).map(
        (t) => t.id,
      ),
    ).toEqual(['a', 'b']);
  });

  it('returns an empty list when there are no top tasks', () => {
    expect(visibleTasks(snap(), {})).toEqual([]);
  });

  it('returns an empty list when the tasks field is missing', () => {
    expect(visibleTasks(snap({ tasks: null }), {})).toEqual([]);
  });
});

describe('hasContent', () => {
  const opts = {};

  it('pomodoro needs a running end time', () => {
    expect(hasContent('pomodoro', snap({ pomodoro: runningFocus() }), opts, 'example.com')).toBe(true);
    expect(
      hasContent(
        'pomodoro',
        snap({ pomodoro: { ...runningFocus(), endTime: NOW } }),
        opts,
        'example.com',
      ),
    ).toBe(true); // ended, but the idle start button is on by default
    expect(hasContent('pomodoro', snap(), opts, 'example.com')).toBe(true);
  });

  it('pomodoro hides when idle and the start button is off', () => {
    const off = { pomodoro: { start: false } };
    expect(hasContent('pomodoro', snap(), off, 'example.com')).toBe(false);
    expect(
      hasContent('pomodoro', snap({ pomodoro: { ...runningFocus(), endTime: NOW } }), off, 'example.com'),
    ).toBe(false);
    expect(hasContent('pomodoro', snap({ pomodoro: runningFocus() }), off, 'example.com')).toBe(true);
  });

  it('rain always has content', () => {
    expect(hasContent('rain', snap(), opts, 'example.com')).toBe(true);
  });

  it('events needs a non-empty list', () => {
    expect(hasContent('events', snap({ events: [eventSoon()] }), opts, 'example.com')).toBe(true);
    expect(hasContent('events', snap(), opts, 'example.com')).toBe(false);
    expect(hasContent('events', snap({ events: null }), opts, 'example.com')).toBe(false);
  });

  it('tasks needs pending tasks and a visible row', () => {
    expect(hasContent('tasks', snap({ tasks: overdueTasks() }), opts, 'example.com')).toBe(true);
    expect(
      hasContent('tasks', snap({ tasks: { ...overdueTasks(), pending: 0 } }), opts, 'example.com'),
    ).toBe(false);
    expect(
      hasContent(
        'tasks',
        snap({ tasks: { pending: 1, top: [{ id: 't', title: 'No due', due: null }] } }),
        { tasks: { dueOnly: true } },
        'example.com',
      ),
    ).toBe(false);
  });

  it('alerts needs unread or a fresh newest item', () => {
    const unread = snap({ feed: [{ id: 'f', type: 'watcher', title: 'A', at: NOW - HOUR }], feedSeenAt: 0 });
    expect(hasContent('alerts', unread, opts, 'example.com')).toBe(true);

    const fresh = snap({ feed: [{ id: 'f', type: 'watcher', title: 'A', at: NOW - 5 * MIN }], feedSeenAt: NOW - 5 * MIN });
    expect(hasContent('alerts', fresh, opts, 'example.com')).toBe(true);

    const old = snap({ feed: [{ id: 'f', type: 'watcher', title: 'A', at: NOW - 11 * MIN }], feedSeenAt: NOW - 11 * MIN });
    expect(hasContent('alerts', old, opts, 'example.com')).toBe(false);

    // An empty (or missing) feed has nothing to show.
    expect(hasContent('alerts', snap(), opts, 'example.com')).toBe(false);
    expect(hasContent('alerts', snap({ feed: null }), opts, 'example.com')).toBe(false);
  });

  it('media needs a title', () => {
    expect(hasContent('media', snap({ media: { title: 'Weightless', artist: 'Marconi Union' } }), opts, 'example.com')).toBe(true);
    expect(hasContent('media', snap({ media: { artist: 'Marconi Union' } }), opts, 'example.com')).toBe(false);
  });

  it('budget needs a matching host and a positive limit', () => {
    const budget = { host: 'example.com', limitMin: 30, usedMs: 5 * MIN };
    expect(hasContent('budget', snap({ budget }), opts, 'example.com')).toBe(true);
    expect(hasContent('budget', snap({ budget }), opts, 'other.com')).toBe(false);
    expect(hasContent('budget', snap({ budget: { ...budget, limitMin: 0 } }), opts, 'example.com')).toBe(false);
    expect(hasContent('budget', snap(), opts, 'example.com')).toBe(false);
  });

  it('date and weather need their snapshot fields', () => {
    expect(hasContent('date', snap({ date: { ne: 'Mangsir 17', en: 'December 3' } }), opts, 'example.com')).toBe(true);
    expect(hasContent('date', snap(), opts, 'example.com')).toBe(false);
    expect(hasContent('weather', snap({ weather: { temperature: 18, description: 'Clear' } }), opts, 'example.com')).toBe(true);
    expect(hasContent('weather', snap(), opts, 'example.com')).toBe(false);
  });

  it('topSites needs a site other than this host', () => {
    expect(hasContent('topSites', snap({ topSites: [{ host: 'other.com' }] }), opts, 'example.com')).toBe(true);
    expect(hasContent('topSites', snap({ topSites: [{ host: 'example.com' }] }), opts, 'example.com')).toBe(false);
    expect(hasContent('topSites', snap(), opts, 'example.com')).toBe(false);
    expect(hasContent('topSites', snap({ topSites: null }), opts, 'example.com')).toBe(false);
  });

  it('bookmarks needs a non-empty list', () => {
    expect(hasContent('bookmarks', snap({ bookmarks: [{ url: 'https://a.com', title: 'A' }] }), opts, 'example.com')).toBe(true);
    expect(hasContent('bookmarks', snap(), opts, 'example.com')).toBe(false);
    expect(hasContent('bookmarks', snap({ bookmarks: null }), opts, 'example.com')).toBe(false);
  });

  it('the page tools are not an item: each one is on or off', () => {
    expect(hasContent('actions', snap(), opts, 'example.com')).toBe(false);
    expect(toolsOn({})).toEqual(['save', 'watch', 'block']);
    expect(toolsOn({ actions: { save: false, watch: false } })).toEqual(['block']);
    // Older settings could turn "Hide on this site" off. It is always there now.
    expect(toolsOn({ actions: { save: false, watch: false, block: false, hide: true } })).toEqual([]);
  });

  it('countdown needs a future target', () => {
    expect(hasContent('countdown', snap({ countdown: { title: 'Launch', targetMs: NOW + MIN } }), opts, 'example.com')).toBe(true);
    expect(hasContent('countdown', snap({ countdown: { title: 'Launch', targetMs: NOW } }), opts, 'example.com')).toBe(false);
    expect(hasContent('countdown', snap(), opts, 'example.com')).toBe(false);
  });

  it('returns false for an unknown module', () => {
    expect(hasContent('unknown', snap({ date: { ne: 'x', en: 'y' } }), opts, 'example.com')).toBe(false);
  });
});

describe('packRows', () => {
  const noStart = { pomodoro: { start: false } };
  // 16 of sides, 3 tools and 3 controls of 32 with their gaps, and a divider after the tools.
  const FIXED = 16 + 104 + 17 + 104;

  it('fits the default items in one row at 880px while no timer is offered', () => {
    const pack = packRows(DEFAULT_MODULES, contentSnap(), noStart, 'example.com', 880);
    expect(pack.rows).toEqual([['events', 'tasks', 'topSites', 'date', 'weather']]);
    expect(pack.tools).toEqual(['save', 'watch', 'block']);
    expect(pack.overflow).toBe(0);
    expect(pack.rowH).toBe(48);
  });

  it('adds up what the stylesheet draws', () => {
    const pack = packRows(['actions', 'date'], contentSnap(), {}, 'example.com', 880);
    expect(pack.width).toBe(FIXED + segWidth('date', {}, contentSnap()) + 17);
  });

  it('keeps the tools out of the items, wherever they are in the list', () => {
    const pack = packRows(['date', 'actions', 'weather'], contentSnap(), {}, 'example.com', 880);
    expect(pack.rows).toEqual([['date', 'weather']]);
    expect(pack.tools).toHaveLength(3);
    expect(packRows(['date'], contentSnap(), {}, 'example.com', 880).tools).toEqual([]);
  });

  it('moves what does not fit into the tray, in order', () => {
    const pack = packRows(DEFAULT_MODULES, contentSnap(), noStart, 'example.com', 560);
    expect(pack.rows.flat()).toEqual(['events', 'tasks', 'topSites', 'date', 'weather']);
    expect(pack.rows.length).toBeGreaterThan(1);
    expect(pack.overflow).toBe(5 - pack.fit);
    expect(pack.width).toBeLessThanOrEqual(560);
  });

  it('keeps the tools and the window controls on a narrow page, with every item in the tray', () => {
    const pack = packRows(DEFAULT_MODULES, contentSnap(), noStart, 'example.com', 300);
    expect(pack.rows[0]).toEqual([]);
    expect(pack.fit).toBe(0);
    expect(pack.overflow).toBe(5);
    expect(pack.width).toBeGreaterThanOrEqual(FIXED + LAYOUT.more + 17);
  });

  it('skips items without content', () => {
    const none = { actions: { save: false, watch: false, block: false }, ...noStart };
    const pack = packRows(DEFAULT_MODULES, snap(), none, 'example.com', 880);
    expect(pack.rows).toEqual([[]]);
    expect(pack.width).toBe(16 + 104);
  });

  it('does not let an item shrink while the strip is open', () => {
    const held = new Map([['date', 200]]);
    const pack = packRows(['date'], contentSnap(), {}, 'example.com', 880, undefined, 'cozy', held);
    expect(pack.width).toBe(16 + 200 + 17 + 104);
  });

  it('drops unknown module ids', () => {
    const pack = packRows(
      ['unknown', 'date'],
      snap({ date: { ne: 'x', en: 'y' } }),
      {},
      'example.com',
      830,
    );
    expect(pack.rows).toEqual([['date']]);
  });

  it('honours a custom contentFn and density', () => {
    const pack = packRows(
      ['events', 'tasks', 'weather'],
      {}, // Settings packs without data
      {},
      'example.com',
      830,
      (id) => id !== 'tasks',
      'compact',
    );
    expect(pack.rows[0]).toEqual(['events', 'weather']);
    expect(pack.rowH).toBe(40);
  });
});

describe('moreFrom', () => {
  it('returns active.length when everything fits in one row', () => {
    expect(moreFrom(['actions', 'date', 'weather'], {}, 'cozy')).toBe(3);
  });

  it('points at the first item under More', () => {
    const active = [...DEFAULT_MODULES, 'bookmarks', 'rain'];
    const index = moreFrom(active, {}, 'cozy');
    expect(index).toBeLessThan(active.length);
    expect(active[index]).not.toBe('actions');
  });

  it('never puts the page tools under More', () => {
    const active = [...DEFAULT_MODULES.slice(1), 'bookmarks', 'rain', 'actions'];
    expect(active[moreFrom(active, {}, 'cozy')]).not.toBe('actions');
  });
});
