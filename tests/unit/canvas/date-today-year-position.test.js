import { describe, it, expect } from 'vitest';
import { getYearPosition } from '../../../app/widgets/dateToday/utils.js';

describe('getYearPosition', () => {
  it('counts day of year and ISO week', () => {
    expect(getYearPosition(new Date(2026, 0, 1))).toEqual({ dayOfYear: 1, week: 1 });
    expect(getYearPosition(new Date(2026, 11, 10))).toEqual({ dayOfYear: 344, week: 50 });
  });
  it('handles leap years', () => {
    expect(getYearPosition(new Date(2024, 11, 31)).dayOfYear).toBe(366);
  });
});
