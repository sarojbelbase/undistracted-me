/**
 * An alarm wakes the service worker, so each periodic one exists only while
 * there is work for it.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';
import { needsTick, nextMidnight } from '../../../app/utilities/backgroundAlarms';

const NOW = new Date(2026, 11, 21, 10, 0, 0).getTime();
const at = (minutes) => {
  const d = new Date(NOW + minutes * 60_000);
  const pad = (n) => String(n).padStart(2, '0');
  return { startDate: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, startTime: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
};
const events = (...minutes) => JSON.stringify(minutes.map((m, i) => ({ id: `e${i}`, title: 'Call', ...at(m) })));

const PERIODIC = ['UM_TICK', 'UM_RSS', 'UM_STOCKS', 'UM_WATCHER'];
const running = (mock) => PERIODIC.filter((name) => mock.alarms.has(name));

const change = async (mock, items) => {
  await mock.chrome.storage.local.set(items);
  await settle(30);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('periodic alarms', () => {
  it('sets none on a fresh install', async () => {
    const mock = createChromeMock();
    await loadWorker(mock);
    mock.chrome.runtime.onInstalled.dispatch({ reason: 'install' });
    await settle(30);

    expect(running(mock)).toEqual([]);
  });

  it('starts each one when its work appears and stops it when the work is gone', async () => {
    const mock = createChromeMock();
    await loadWorker(mock);

    await change(mock, { widget_events: events(60) });
    expect(running(mock)).toEqual(['UM_TICK']);

    await change(mock, {
      rss_feed_config: [{ url: 'https://a.example/rss', label: 'A' }],
      stocks_config: ['NEPSE'],
      'watcher:items': [{ id: 'w1', url: 'https://b.example', enabled: true, lastCheckedAt: NOW }],
    });
    expect(running(mock)).toEqual(PERIODIC);

    await change(mock, {
      widget_events: '[]',
      rss_feed_config: [],
      stocks_config: [],
      'watcher:items': [{ id: 'w1', enabled: false }],
    });
    expect(running(mock)).toEqual([]);
  });

  it('clears the ones an older version left running', async () => {
    const mock = createChromeMock({ alarms: PERIODIC.map((name) => ({ name, periodInMinutes: 1 })) });

    await loadWorker(mock);

    expect(running(mock)).toEqual([]);
  });

  it('reminds of an event that starts before the first minute tick', async () => {
    const mock = createChromeMock();
    await loadWorker(mock);

    await change(mock, { widget_events: events(0.75) });

    expect(mock.notifications.map((n) => n.id.split('_')[0])).toEqual(['event']);
  });

  it('stops the tick once the last event has started', async () => {
    const mock = createChromeMock({ local: { widget_events: events(2) } });
    await loadWorker(mock);
    expect(running(mock)).toEqual(['UM_TICK']);

    vi.setSystemTime(NOW + 10 * 60_000);
    mock.fireAlarm('UM_TICK');
    await settle(30);

    expect(running(mock)).toEqual([]);
  });

  it('keeps the tick while a flow records', async () => {
    const mock = createChromeMock();
    await loadWorker(mock);

    await mock.chrome.storage.session.set({ um_flow_rec: { name: 'x', startedAt: NOW } });
    await settle(30);

    expect(running(mock)).toEqual(['UM_TICK']);
  });
});

describe('needsTick', () => {
  const none = {};

  it.each([
    ['nothing saved', {}, false],
    ['only past events', { widget_events: events(-120) }, false],
    ['an event still running', { widget_events: JSON.stringify([{ id: 'e', ...at(-60), endTime: '23:59' }]) }, true],
    ['a birthday', { occasions_manual: [{ name: 'A', month: 1, day: 1 }] }, true],
    ['a subscription', { 'subscriptions:items': [{ id: 's' }] }, true],
    ['only paused subscriptions', { 'subscriptions:items': [{ id: 's', paused: true }] }, false],
    ['a profile schedule', { um_profile_schedules: [{ id: 'p', schedule: { enabled: true } }] }, true],
    ['a scheduled routine', { um_profile_schedules: [{ id: 'p', routines: [{ id: 'r', trigger: { type: 'schedule' } }] }] }, true],
    ['only a site routine', { um_profile_schedules: [{ id: 'p', routines: [{ id: 'r', trigger: { type: 'app' } }] }] }, false],
    ['AI access on', { um_mcp: { enabled: true } }, true],
    ['a timer started on a website', { um_notch_pomodoro: { running: true, owner: 'sw' } }, true],
    ['a timer the new tab owns', { um_notch_pomodoro: { running: true, owner: 'app' } }, false],
  ])('%s', (_label, local, expected) => {
    expect(needsTick(local, none, NOW)).toBe(expected);
  });
});

describe('the midnight refresh', () => {
  const tz = process.env.TZ;
  beforeEach(() => { process.env.TZ = 'America/Los_Angeles'; });
  afterEach(() => { process.env.TZ = tz; });

  const iso = (ms) => new Date(ms).toISOString();

  it('comes at the next local or Nepali midnight, whichever is first', () => {
    expect(iso(nextMidnight(Date.parse('2026-12-21T10:00:00Z')))).toBe('2026-12-21T18:15:00.000Z');
    expect(iso(nextMidnight(Date.parse('2026-12-21T19:00:00Z')))).toBe('2026-12-22T08:00:00.000Z');
  });

  it('refreshes the notch date and books the next one', async () => {
    vi.setSystemTime(new Date('2026-12-21T10:00:00Z'));
    const mock = createChromeMock();
    await loadWorker(mock);
    const booked = mock.alarms.get('UM_MIDNIGHT').scheduledTime;
    expect(iso(booked)).toBe('2026-12-21T18:15:01.000Z');
    const before = mock.local.um_notch_ambient.date;

    vi.setSystemTime(booked);
    mock.fireAlarm('UM_MIDNIGHT');
    await settle(30);

    expect(mock.local.um_notch_ambient.date).not.toEqual(before);
    expect(iso(mock.alarms.get('UM_MIDNIGHT').scheduledTime)).toBe('2026-12-22T08:00:01.000Z');
  });

  it('does not rewrite an unchanged notch mirror on each start', async () => {
    const mock = createChromeMock();
    await loadWorker(mock);
    const first = mock.local.um_notch_ambient.at;

    vi.setSystemTime(NOW + 60_000);
    await loadWorker(mock);

    expect(mock.local.um_notch_ambient.at).toBe(first);
  });
});
