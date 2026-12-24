/**
 * What the focus history adds up to, and which sessions its list shows. These
 * cover the pure helpers behind the Pomodoro expanded view.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { drainPomodoroInbox, loadHistory } from '../../../app/widgets/pomodoro/utils';
import { findSessions, focusStats, groupByDay, sessionSource } from '../../../app/widgets/pomodoro/stats';

const mk = (over = {}) => ({
  id: String(Math.random()),
  preset: '25 min',
  duration: 1500,
  completedAt: 1000,
  type: 'focus',
  note: '',
  ...over,
});

describe('sessionSource', () => {
  it('uses where it finished, then where it started, then legacy', () => {
    expect(sessionSource(mk({ completedFrom: 'note', startedFrom: 'website' }))).toBe('note');
    expect(sessionSource(mk({ startedFrom: 'canvas' }))).toBe('canvas');
    expect(sessionSource(mk())).toBe('legacy');
    expect(sessionSource(mk({ completedFrom: 'nowhere' }))).toBe('legacy');
  });
});

describe('focusStats', () => {
  const now = new Date(2026, 2, 10, 15, 0); // a Tuesday, two days after US clocks changed
  const ago = (days, over = {}) => mk({ completedAt: new Date(2026, 2, 10 - days, 9, 0).getTime(), ...over });

  it('adds up today, the last 7 days and the 7 before them', () => {
    const stats = focusStats([ago(0), ago(0), ago(3, { duration: 3000 }), ago(6), ago(7), ago(13), ago(14)], now);
    expect(stats).toMatchObject({ total: 7, today: 50, week: 125, before: 50 });
    expect(stats.days.map((d) => d.minutes)).toEqual([25, 0, 0, 50, 0, 0, 50]);
    expect(stats.days.at(-1).key).toBe('2026-03-10');
  });

  it('leaves out breaks and gives stopped sessions no time', () => {
    const stats = focusStats([ago(0, { type: 'break' }), ago(0, { completed: false, elapsed: 600 })], now);
    expect(stats).toMatchObject({ total: 1, today: 0, week: 0, streak: 0 });
  });

  it('keeps a streak alive until the day is over and knows the longest one', () => {
    const history = [ago(1), ago(2), ago(5), ago(6), ago(7), ago(8)];
    expect(focusStats(history, now)).toMatchObject({ streak: 2, longest: 4 });
    expect(focusStats([ago(0), ...history], now).streak).toBe(3);
    expect(focusStats([ago(2)], now).streak).toBe(0);
    expect(focusStats([], now)).toMatchObject({ total: 0, streak: 0, longest: 0 });
  });
});

describe('findSessions', () => {
  const day = (d, h) => new Date(2026, 2, d, h).getTime();
  const history = [
    mk({ id: 'a', completedAt: day(1, 9), note: 'Write intro' }),
    mk({ id: 'b', completedAt: day(2, 9), host: 'github.com', completed: false, elapsed: 120 }),
    mk({ id: 'c', completedAt: day(1, 11) }),
    mk({ id: 'd', completedAt: day(2, 10), type: 'break' }),
  ];
  const ids = (list) => list.map((s) => s.id);

  it('sorts newest first and finds by day or by words', () => {
    expect(ids(findSessions(history))).toEqual(['b', 'c', 'a']);
    expect(ids(findSessions(history, { day: '2026-03-01' }))).toEqual(['c', 'a']);
    expect(ids(findSessions(history, { query: 'GitHub' }))).toEqual(['b']);
    expect(ids(findSessions(history, { query: 'intro' }))).toEqual(['a']);
  });

  it('groups them under their day with the time that counted', () => {
    const groups = groupByDay(findSessions(history));
    expect(groups.map((g) => [g.key, g.minutes, ids(g.sessions)])).toEqual([
      ['2026-03-02', 0, ['b']],
      ['2026-03-01', 50, ['c', 'a']],
    ]);
  });
});

describe('drainPomodoroInbox', () => {
  beforeEach(() => localStorage.clear());

  it('files records once, even when drained twice', () => {
    const rec = mk({ id: 'inbox-1', completedFrom: 'website', startedFrom: 'website', completed: true });
    expect(drainPomodoroInbox([rec])).toBe(1);
    expect(drainPomodoroInbox([rec])).toBe(0);
    expect(loadHistory().filter((h) => h.id === 'inbox-1')).toHaveLength(1);
  });

  it('ignores junk', () => {
    expect(drainPomodoroInbox(undefined)).toBe(0);
    expect(drainPomodoroInbox([null, {}])).toBe(0);
  });
});
