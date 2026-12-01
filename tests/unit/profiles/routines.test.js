/**
 * Tests for the Routines pure module (Phase 1): `normalizeRoutine`,
 * `normalizeRoutines` and `isRoutineScheduleDue` in app/profiles/routines.js.
 */
import { describe, it, expect } from 'vitest';
import {
  normalizeRoutine,
  normalizeRoutines,
  isRoutineScheduleDue,
  ROUTINE_TRIGGER_TYPES,
} from '../../../app/profiles/routines.js';

const valid = {
  id: 'rout_1',
  name: 'Work start',
  enabled: true,
  icon: 'star',
  color: 'Cocoa',
  trigger: { type: 'schedule', time: '09:00', days: [1, 2, 3] },
  actions: [
    { type: 'activateProfile', params: { profileId: 'prof_work' } },
    { type: 'notify', params: { title: 'Focus time' } },
  ],
};

describe('normalizeRoutine', () => {
  it('returns null for non-objects, arrays and missing ids', () => {
    expect(normalizeRoutine(null)).toBeNull();
    expect(normalizeRoutine(undefined)).toBeNull();
    expect(normalizeRoutine([])).toBeNull();
    expect(normalizeRoutine({ name: 'No id' })).toBeNull();
    expect(normalizeRoutine({ id: '  ' })).toBeNull();
  });

  it('preserves valid fields and defaults the rest', () => {
    const r = normalizeRoutine(valid);
    expect(r).toMatchObject({
      id: 'rout_1',
      name: 'Work start',
      enabled: true,
      icon: 'star',
      color: 'Cocoa',
      trigger: { type: 'schedule', time: '09:00', days: [1, 2, 3] },
    });
    expect(r.actions).toHaveLength(2);
  });

  it('defaults name, icon, color and enabled when absent', () => {
    const r = normalizeRoutine({ id: 'rout_2', trigger: { type: 'manual' }, actions: [] });
    expect(r.name).toBe('Routine');
    expect(r.icon).toBe('star');
    expect(r.color).toBe('Cocoa');
    expect(r.enabled).toBe(true);
  });

  it('drops unknown action types and invalid action entries', () => {
    const r = normalizeRoutine({
      id: 'rout_3',
      actions: [
        { type: 'notify', params: { title: 'ok' } },
        { type: 'nope', params: {} },
        'garbage',
        null,
      ],
    });
    expect(r.actions).toEqual([{ type: 'notify', params: { title: 'ok' } }]);
  });

  it('normalizes an invalid trigger type back to manual and drops bad time/days', () => {
    const r = normalizeRoutine({
      id: 'rout_4',
      trigger: { type: 'bogus', time: '99:99', days: [0, 9, -1, 'x'] },
    });
    expect(r.trigger).toEqual({ type: 'manual', time: null, days: [0] });
  });

  it('never shares references with the input', () => {
    const r = normalizeRoutine(valid);
    expect(r.actions).not.toBe(valid.actions);
    expect(r.trigger).not.toBe(valid.trigger);
    expect(r.trigger.days).not.toBe(valid.trigger.days);
  });
});

describe('normalizeRoutines', () => {
  it('returns an empty array for non-array input', () => {
    expect(normalizeRoutines(null)).toEqual([]);
    expect(normalizeRoutines({})).toEqual([]);
  });

  it('drops invalid entries and duplicate ids (first wins)', () => {
    const out = normalizeRoutines([
      valid,
      { name: 'no id' },
      { ...valid, name: 'duplicate' },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].name).toBe('Work start');
  });
});

describe('isRoutineScheduleDue', () => {
  // Monday 2026-01-05 (getDay() === 1)
  const mondayAt = (hh, mm) => new Date(2026, 0, 5, hh, mm, 0, 0);

  it('is due when time and day both match', () => {
    const trigger = { type: 'schedule', time: '09:00', days: [1, 3] };
    expect(isRoutineScheduleDue(trigger, mondayAt(9, 0))).toBe(true);
  });

  it('is not due on a non-listed day', () => {
    const trigger = { type: 'schedule', time: '09:00', days: [2, 3] };
    expect(isRoutineScheduleDue(trigger, mondayAt(9, 0))).toBe(false);
  });

  it('is not due at a different time', () => {
    const trigger = { type: 'schedule', time: '09:00', days: [1] };
    expect(isRoutineScheduleDue(trigger, mondayAt(9, 1))).toBe(false);
  });

  it('is false for non-schedule triggers and malformed times', () => {
    expect(isRoutineScheduleDue({ type: 'manual' }, mondayAt(9, 0))).toBe(false);
    expect(isRoutineScheduleDue({ type: 'profile' }, mondayAt(9, 0))).toBe(false);
    expect(isRoutineScheduleDue({ type: 'schedule', time: null, days: [1] }, mondayAt(9, 0))).toBe(false);
    expect(isRoutineScheduleDue({ type: 'schedule', time: '99:00', days: [1] }, mondayAt(9, 0))).toBe(false);
  });

  it('exposes the three Phase 1 trigger types', () => {
    expect(ROUTINE_TRIGGER_TYPES).toEqual(['manual', 'schedule', 'profile']);
  });
});
