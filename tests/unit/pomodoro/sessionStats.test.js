/**
 * Where a focus session finished decides which source it counts under in the
 * Pomodoro expanded view. These cover the pure helpers behind that view.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  sessionSource, statsBySource, completionRate, filterSessions, drainPomodoroInbox, loadHistory,
} from '../../../app/widgets/pomodoro/utils';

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

describe('statsBySource', () => {
  const history = [
    mk({ completedFrom: 'canvas' }),
    mk({ completedFrom: 'canvas', completed: false, elapsed: 300 }),
    mk({ completedFrom: 'website', startedFrom: 'website', duration: 3600 }),
    mk({ type: 'break', completedFrom: 'canvas' }),
  ];

  it('counts finished and stopped sessions per source, ignoring breaks', () => {
    const out = statsBySource(history);
    expect(out.canvas).toEqual({ total: 2, completed: 1, stopped: 1, minutes: 25 });
    expect(out.website).toEqual({ total: 1, completed: 1, stopped: 0, minutes: 60 });
    expect(out.focus.total).toBe(0);
  });

  it('reports the share of sessions seen through', () => {
    expect(completionRate(history)).toBeCloseTo(2 / 3);
    expect(completionRate([])).toBe(0);
  });
});

describe('filterSessions', () => {
  const history = [
    mk({ id: 'a', completedAt: 1, completedFrom: 'note', note: 'Write intro' }),
    mk({ id: 'b', completedAt: 3, completedFrom: 'website', host: 'github.com', completed: false, elapsed: 120 }),
    mk({ id: 'c', completedAt: 2, completedFrom: 'note' }),
  ];

  it('sorts newest first and filters by source, status and text', () => {
    expect(filterSessions(history).map((s) => s.id)).toEqual(['b', 'c', 'a']);
    expect(filterSessions(history, { source: 'note' }).map((s) => s.id)).toEqual(['c', 'a']);
    expect(filterSessions(history, { status: 'stopped' }).map((s) => s.id)).toEqual(['b']);
    expect(filterSessions(history, { status: 'completed' }).map((s) => s.id)).toEqual(['c', 'a']);
    expect(filterSessions(history, { query: 'github' }).map((s) => s.id)).toEqual(['b']);
    expect(filterSessions(history, { query: 'intro' }).map((s) => s.id)).toEqual(['a']);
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
