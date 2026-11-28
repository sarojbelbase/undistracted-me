/**
 * Tests for the Profile Studio pure helpers (P3-01b, PROF-3 / 4.11.0):
 * `triStateFromBoolean`, `booleanFromTriState` and `toggleScheduleDay` in
 * app/profiles/profileStudioUtils.js.
 */
import { describe, it, expect } from 'vitest';
import {
  triStateFromBoolean,
  booleanFromTriState,
  toggleScheduleDay,
} from '../../../app/profiles/profileStudioUtils.js';

describe('triStateFromBoolean', () => {
  it('maps undefined to inherit', () => {
    expect(triStateFromBoolean(undefined)).toBe('inherit');
  });

  it('maps true to on and false to off', () => {
    expect(triStateFromBoolean(true)).toBe('on');
    expect(triStateFromBoolean(false)).toBe('off');
  });
});

describe('booleanFromTriState', () => {
  it('maps inherit to undefined', () => {
    expect(booleanFromTriState('inherit')).toBeUndefined();
  });

  it('maps on to true and off to false', () => {
    expect(booleanFromTriState('on')).toBe(true);
    expect(booleanFromTriState('off')).toBe(false);
  });
});

describe('toggleScheduleDay', () => {
  it('adds a day and sorts ascending (Sunday first)', () => {
    expect(toggleScheduleDay([1, 5], 0)).toEqual([0, 1, 5]);
  });

  it('removes an existing day', () => {
    expect(toggleScheduleDay([0, 1, 5], 1)).toEqual([0, 5]);
  });

  it('returns a fresh array and never mutates the input', () => {
    const days = [1, 3];
    const next = toggleScheduleDay(days, 5);
    expect(next).not.toBe(days);
    expect(days).toEqual([1, 3]);
  });

  it('treats a missing days array as empty', () => {
    expect(toggleScheduleDay(undefined, 2)).toEqual([2]);
  });
});
