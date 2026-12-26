/** How long a Look Away break lasts, shared by the new tab, websites and the worker. */
import { describe, it, expect } from 'vitest';
import { BREAK_SECS, BREAK_STALE_MS, BREAK_FOG_MS, breakLeft } from '../../../app/constants/notch';

const NOW = new Date(2026, 11, 3, 10, 0, 0).getTime();
const MIN = 60_000;

describe('break timing', () => {
  it('lasts a minute and goes stale after twenty', () => {
    expect(BREAK_SECS).toBe(60);
    expect(BREAK_STALE_MS).toBe(20 * MIN);
  });

  it('counts the seconds left from when its minute started', () => {
    expect(breakLeft(NOW, NOW)).toBe(60);
    expect(breakLeft(NOW, NOW + 15_000)).toBe(45);
    expect(breakLeft(NOW, NOW + 59_900)).toBe(1);
  });

  it('is the whole minute while the fog is still coming in', () => {
    expect(breakLeft(NOW + BREAK_FOG_MS, NOW)).toBe(60);
  });

  it('never goes below zero', () => {
    expect(breakLeft(NOW, NOW + 60_000)).toBe(0);
    expect(breakLeft(NOW, NOW + 10 * MIN)).toBe(0);
  });
});
