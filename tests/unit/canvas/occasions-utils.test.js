import { describe, it, expect } from 'vitest';
import { computeUpcoming } from '../../../app/widgets/occasions/utils';

const raw = Array.from({ length: 6 }, (_, i) => ({
  id: `o${i}`,
  name: `Person ${i}`,
  type: 'birthday',
  month: ((new Date().getMonth() + i) % 12) + 1,
  day: 15,
}));

describe('computeUpcoming limit', () => {
  it('defaults to three entries', () => {
    expect(computeUpcoming(raw)).toHaveLength(3);
  });
  it('honours a larger limit for taller cards', () => {
    expect(computeUpcoming(raw, 4)).toHaveLength(4);
    expect(computeUpcoming(raw, 6)).toHaveLength(6);
  });
  it('sorts soonest first', () => {
    const out = computeUpcoming(raw, 6);
    const days = out.map((e) => e.daysAway);
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });
});
