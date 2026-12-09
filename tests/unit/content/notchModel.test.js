/**
 * Unit tests for app/content/notchModel.js.
 *
 * The model is the pure core of the Notch strip: geometry, module widths,
 * formatters and the priority resolver. It has no imports and no DOM access,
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
  resolveLive,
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
    expect(TIMING.countdownLiveMs).toBe(10 * MIN);
  });

  it('exposes the layout contract', () => {
    expect(LAYOUT.rowH).toEqual({ cozy: 52, compact: 44 });
    expect(LAYOUT.tools).toBe(44);
    expect(LAYOUT.moreChip).toBe(40);
    expect(LAYOUT.pad).toBe(4);
    expect(LAYOUT.maxWidth).toBe(880);
    expect(LAYOUT.margin).toBe(32);
    expect(LAYOUT.liveH).toBe(28);
    expect(LAYOUT.rest).toEqual({ h: [56, 6], v: [6, 44] });
  });

  it('keeps the default module order', () => {
    expect(DEFAULT_MODULES).toEqual([
      'pomodoro',
      'events',
      'tasks',
      'alerts',
      'media',
      'budget',
      'actions',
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
      liveInTab: true,
      edgeLight: true,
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
    expect(optionValue({}, 'bookmarks', 'count')).toBe(2);
    expect(optionValue({}, 'actions', 'hide')).toBe(true);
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
  it('narrows the focus timer while idle', () => {
    expect(segWidth('pomodoro', {}, snap())).toBe(132);
    expect(segWidth('pomodoro', {}, snap({ pomodoro: runningFocus() }))).toBe(168);
  });

  it('returns the fixed width for static modules', () => {
    expect(segWidth('pomodoro', {})).toBe(168);
    expect(segWidth('media', {})).toBe(236);
    expect(segWidth('budget', {})).toBe(148);
    expect(segWidth('date', {})).toBe(128);
    expect(segWidth('weather', {})).toBe(108);
    expect(segWidth('countdown', {})).toBe(140);
    expect(segWidth('rain', {})).toBe(112);
  });

  it('reads option-driven widths', () => {
    expect(segWidth('events', {})).toBe(156);
    expect(segWidth('events', { events: { count: 2 } })).toBe(208);
    expect(segWidth('tasks', {})).toBe(148);
    expect(segWidth('tasks', { tasks: { count: 2 } })).toBe(200);
    expect(segWidth('alerts', {})).toBe(168);
    expect(segWidth('alerts', { alerts: { count: 2 } })).toBe(212);
    expect(segWidth('bookmarks', {})).toBe(188);
    expect(segWidth('bookmarks', { bookmarks: { count: 1 } })).toBe(168);
    expect(segWidth('bookmarks', { bookmarks: { count: 2 } })).toBe(188);
  });

  it('scales top sites from the count', () => {
    expect(segWidth('topSites', {})).toBe(108);
    expect(segWidth('topSites', { topSites: { count: 6 } })).toBe(192);
  });

  it('scales actions from the enabled keys', () => {
    expect(segWidth('actions', {})).toBe(130);
    expect(segWidth('actions', { actions: { save: false, watch: false } })).toBe(
      54,
    );
    expect(
      segWidth('actions', { actions: { save: false, watch: true, hide: false } }),
    ).toBe(54);
    expect(
      segWidth('actions', { actions: { save: true, watch: false, hide: true } }),
    ).toBe(92);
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

describe('resolveLive', () => {
  it('returns kind none when nothing is live', () => {
    expect(resolveLive(snap(), NOW, null)).toEqual({
      kind: 'none',
      tone: 'none',
      pulse: 'none',
      title: '',
      sub: '',
      progress: null,
      extra: 0,
    });
  });

  it('treats a missing events list and a zero duration defensively', () => {
    // `snap.events || []` fallback when events is null.
    expect(resolveLive(snap({ events: null }), NOW, null).kind).toBe('none');

    // `p.duration || 1` fallback when a running pomodoro has no duration.
    const live = resolveLive(
      snap({ pomodoro: { endTime: NOW + 10 * MIN, duration: 0, sessionType: 'focus' } }),
      NOW,
      null,
    );
    expect(live.kind).toBe('pomodoro');
    expect(live.progress).toBeGreaterThanOrEqual(0);
  });

  it('puts an alert peek first and counts the rest as extra', () => {
    const live = resolveLive(
      snap({
        pomodoro: runningFocus(),
        events: [eventSoon()],
        countdown: { title: 'Launch', targetMs: NOW + 5 * MIN },
        tasks: overdueTasks(),
      }),
      NOW,
      { type: 'watcher', title: 'Deploy done', message: 'build 42' },
    );

    expect(live.kind).toBe('alert');
    expect(live.tone).toBe('sky');
    expect(live.title).toBe('Deploy done');
    expect(live.sub).toBe('build 42');
    expect(live.extra).toBe(4);
  });

  it('falls back to the accent tone for an unknown alert type', () => {
    const live = resolveLive(snap(), NOW, {
      type: 'unknown',
      title: 'Hello',
      message: 'Body',
    });
    expect(live.kind).toBe('alert');
    expect(live.tone).toBe('accent');
  });

  it('prefers a running focus timer over the event and the rest', () => {
    const live = resolveLive(
      snap({
        pomodoro: runningFocus(),
        events: [eventSoon()],
        countdown: { title: 'Launch', targetMs: NOW + 5 * MIN },
        tasks: overdueTasks(),
      }),
      NOW,
      null,
    );

    expect(live.kind).toBe('pomodoro');
    expect(live.tone).toBe('accent');
    expect(live.title).toBe('10:00');
    expect(live.sub).toBe('Focus');
    expect(live.pulse).toBe('steady');
    expect(live.progress).toBeCloseTo(0.6, 5);
    expect(live.extra).toBe(3);
  });

  it('tones a break in emerald and labels a long break', () => {
    const breakLive = resolveLive(
      snap({ pomodoro: { ...runningFocus(), sessionType: 'break' } }),
      NOW,
      null,
    );
    expect(breakLive.tone).toBe('emerald');
    expect(breakLive.sub).toBe('Break');

    const longLive = resolveLive(
      snap({ pomodoro: { ...runningFocus(), sessionType: 'longBreak' } }),
      NOW,
      null,
    );
    expect(longLive.sub).toBe('Long break');
  });

  it('takes an event within 15 minutes or in progress', () => {
    const soon = resolveLive(snap({ events: [eventSoon()] }), NOW, null);
    expect(soon.kind).toBe('event');
    expect(soon.tone).toBe('amber');
    expect(soon.pulse).toBe('breath');
    expect(soon.title).toBe('Design review');
    expect(soon.extra).toBe(0);

    const inProgress = resolveLive(
      snap({
        events: [
          { id: 'e1', title: 'Standup', startMs: NOW - 5 * MIN, endMs: NOW + 10 * MIN },
        ],
      }),
      NOW,
      null,
    );
    expect(inProgress.kind).toBe('event');
    expect(inProgress.sub).toBe('Now');
  });

  it('ignores events beyond 15 minutes or already ended', () => {
    const beyond = resolveLive(
      snap({ events: [{ ...eventSoon(), startMs: NOW + 16 * MIN }] }),
      NOW,
      null,
    );
    expect(beyond.kind).toBe('none');

    const ended = resolveLive(
      snap({
        events: [
          { id: 'e1', title: 'Past', startMs: NOW - 40 * MIN, endMs: NOW - 10 * MIN },
        ],
      }),
      NOW,
      null,
    );
    expect(ended.kind).toBe('none');
  });

  it('only takes the first qualifying event', () => {
    const live = resolveLive(
      snap({
        events: [eventSoon(), { ...eventSoon(), id: 'e2', title: 'Second' }],
      }),
      NOW,
      null,
    );
    expect(live.title).toBe('Design review');
    expect(live.extra).toBe(0);
  });

  it('takes a countdown within 10 minutes only', () => {
    const soon = resolveLive(
      snap({ countdown: { title: 'Launch', targetMs: NOW + 10 * MIN } }),
      NOW,
      null,
    );
    expect(soon.kind).toBe('countdown');
    expect(soon.sub).toBe('in 10 min');
    expect(soon.extra).toBe(0);

    expect(
      resolveLive(
        snap({ countdown: { title: 'Launch', targetMs: NOW + 11 * MIN } }),
        NOW,
        null,
      ).kind,
    ).toBe('none');

    expect(
      resolveLive(
        snap({ countdown: { title: 'Launch', targetMs: NOW - 1 } }),
        NOW,
        null,
      ).kind,
    ).toBe('none');
  });

  it('marks overdue tasks quiet and keeps them last', () => {
    const live = resolveLive(snap({ tasks: overdueTasks() }), NOW, null);
    expect(live.kind).toBe('overdue');
    expect(live.tone).toBe('rose');
    expect(live.quiet).toBe(true);
    expect(live.title).toBe('2 overdue');
    expect(live.sub).toBe('Ship the plan');
    expect(live.extra).toBe(0);

    // No top task: the subtitle falls back to an empty string.
    const bare = resolveLive(
      snap({ tasks: { pending: 1, dueSoon: 0, overdue: 1, top: [] } }),
      NOW,
      null,
    );
    expect(bare.kind).toBe('overdue');
    expect(bare.sub).toBe('');
  });

  it('counts overdue tasks as extra behind a live event', () => {
    const live = resolveLive(
      snap({ events: [eventSoon()], tasks: overdueTasks() }),
      NOW,
      null,
    );
    expect(live.kind).toBe('event');
    expect(live.extra).toBe(1);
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

  it('actions needs at least one enabled key', () => {
    expect(hasContent('actions', snap(), opts, 'example.com')).toBe(true);
    expect(
      hasContent(
        'actions',
        snap(),
        { actions: { save: false, watch: false, hide: false } },
        'example.com',
      ),
    ).toBe(false);
    expect(
      hasContent(
        'actions',
        snap(),
        { actions: { save: false, watch: false, hide: true } },
        'example.com',
      ),
    ).toBe(true);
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
  it('fits the default persistent modules in one row at 830px (start button off)', () => {
    const noStart = { pomodoro: { start: false } };
    const pack = packRows(DEFAULT_MODULES, contentSnap(), noStart, 'example.com', 830);

    expect(pack.rows).toHaveLength(1);
    expect(pack.rows[0]).toEqual([
      'events',
      'tasks',
      'actions',
      'topSites',
      'date',
      'weather',
    ]);
    expect(pack.fit).toBe(6);
    expect(pack.overflow).toBe(0);
    expect(pack.width).toBe(830);
    expect(pack.rowH).toBe(52);
  });

  it('moves the last default modules to the tray when the idle timer takes a slot', () => {
    const pack = packRows(DEFAULT_MODULES, contentSnap(), {}, 'example.com', 830);

    expect(pack.rows[0]).toEqual(['pomodoro', 'events', 'tasks', 'actions', 'topSites']);
    expect(pack.rows[1]).toEqual(['date', 'weather']);
    expect(pack.overflow).toBe(2);
  });

  it('spills to a second row on a narrow budget', () => {
    const noStart = { pomodoro: { start: false } };
    const pack = packRows(DEFAULT_MODULES, contentSnap(), noStart, 'example.com', 500);

    expect(pack.rows.length).toBeGreaterThan(1);
    expect(pack.fit).toBe(2);
    expect(pack.fit).toBeLessThan(6);
    expect(pack.overflow).toBe(4);
    expect(pack.rows[0]).toEqual(['events', 'tasks']);
    expect(pack.rows[1]).toEqual(['actions', 'topSites', 'date', 'weather']);
    expect(pack.width).toBeGreaterThan(220);
  });

  it('always puts at least one module in a row', () => {
    const wide = snap({ media: { title: 'Weightless', artist: 'Marconi Union' } });
    const pack = packRows(['media'], wide, {}, 'example.com', 100);

    expect(pack.rows).toEqual([['media']]);
    expect(pack.fit).toBe(1);
    expect(pack.overflow).toBe(0);
    expect(pack.width).toBe(8 + 236 + 44);
  });

  it('skips modules without content', () => {
    const none = { actions: { save: false, watch: false, hide: false }, pomodoro: { start: false } };
    const pack = packRows(DEFAULT_MODULES, snap(), none, 'example.com', 830);
    expect(pack.rows).toEqual([[]]);
    expect(pack.fit).toBe(0);
    expect(pack.overflow).toBe(0);
    expect(pack.width).toBe(220);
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
      snap(),
      {},
      'example.com',
      830,
      (id) => id !== 'tasks',
      'compact',
    );
    expect(pack.rows[0]).toEqual(['events', 'weather']);
    expect(pack.rowH).toBe(44);
  });
});

describe('moreFrom', () => {
  it('returns active.length when everything fits in one row', () => {
    const noStart = { pomodoro: { start: false } };
    expect(moreFrom(DEFAULT_MODULES, noStart, 'cozy')).toBe(DEFAULT_MODULES.length);
  });

  it('starts the tray at the date when the idle focus timer is on', () => {
    const index = moreFrom(DEFAULT_MODULES, {}, 'cozy');
    expect(DEFAULT_MODULES[index]).toBe('date');
  });

  it('returns the index where row 1 ends when it spills', () => {
    const active = [...DEFAULT_MODULES, 'bookmarks'];
    const index = moreFrom(active, { pomodoro: { start: false } }, 'cozy');

    expect(index).toBe(10);
    expect(index).toBeLessThan(active.length);
    expect(active[index]).toBe('bookmarks');
  });
});
