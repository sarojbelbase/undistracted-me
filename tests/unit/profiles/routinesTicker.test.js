import { describe, it, expect } from 'vitest';
import { needsRoutineTicker } from '../../../app/profiles/routinesRuntime.js';

describe('needsRoutineTicker', () => {
  it('is false with no routines', () => {
    expect(needsRoutineTicker([])).toBe(false);
    expect(needsRoutineTicker(undefined)).toBe(false);
  });

  it('is false when only profile or location routines exist', () => {
    expect(
      needsRoutineTicker([
        { id: 'a', enabled: true, trigger: { type: 'profile' } },
        { id: 'b', enabled: true, trigger: { type: 'location' } },
      ]),
    ).toBe(false);
  });

  it('ignores disabled schedule routines', () => {
    expect(
      needsRoutineTicker([{ id: 'a', enabled: false, trigger: { type: 'schedule' } }]),
    ).toBe(false);
  });

  it('is true for an enabled schedule or battery routine', () => {
    expect(
      needsRoutineTicker([{ id: 'a', enabled: true, trigger: { type: 'schedule' } }]),
    ).toBe(true);
    expect(
      needsRoutineTicker([{ id: 'a', enabled: true, trigger: { type: 'battery' } }]),
    ).toBe(true);
  });
});
