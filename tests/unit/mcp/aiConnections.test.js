import { describe, it, expect } from 'vitest';
import {
  maskToken,
  formatActivityTime,
  normalizeActivity,
} from '../../../app/hooks/useMcpConfig.js';

describe('maskToken', () => {
  it('masks any non-empty token to a fixed bullet string', () => {
    expect(maskToken('abc123')).toBe('••••');
    expect(maskToken('   x   ')).toBe('••••');
  });

  it('returns an empty string for empty, whitespace-only or non-string tokens', () => {
    expect(maskToken('')).toBe('');
    expect(maskToken('   ')).toBe('');
    expect(maskToken(undefined)).toBe('');
    expect(maskToken(null)).toBe('');
    expect(maskToken(123)).toBe('');
  });
});

describe('formatActivityTime', () => {
  const now = 1_700_000_000_000;

  it('renders a recent past time as a compact relative label', () => {
    expect(formatActivityTime(now - 3 * 60 * 1000, now)).toBe('3m ago');
    expect(formatActivityTime(now - 500, now)).toBe('just now');
  });

  it('returns an empty string for a missing or invalid time', () => {
    expect(formatActivityTime(undefined, now)).toBe('');
    expect(formatActivityTime(NaN, now)).toBe('');
    expect(formatActivityTime(Number.POSITIVE_INFINITY, now)).toBe('');
  });
});

describe('normalizeActivity', () => {
  it('returns an empty array for a non-array value', () => {
    expect(normalizeActivity(undefined)).toEqual([]);
    expect(normalizeActivity(null)).toEqual([]);
    expect(normalizeActivity({})).toEqual([]);
    expect(normalizeActivity('nope')).toEqual([]);
  });

  it('keeps only well-formed entries and coerces ok to a boolean', () => {
    const raw = [
      { tool: 'list_profiles', time: 1000, ok: true },
      { tool: 'block_site', time: 2000, ok: false },
      { tool: 'save_to_pocket', time: 3000, ok: 1 },
      { tool: '', time: 4000, ok: true },
      { time: 5000, ok: true },
      null,
      { tool: 'activate_profile', ok: true },
    ];
    expect(normalizeActivity(raw)).toEqual([
      { tool: 'list_profiles', time: 1000, ok: true },
      { tool: 'block_site', time: 2000, ok: false },
      { tool: 'save_to_pocket', time: 3000, ok: false },
      { tool: 'activate_profile', time: NaN, ok: true },
    ]);
  });

  it('returns a fresh array so callers can slice or reverse safely', () => {
    const input = [{ tool: 'a', time: 1, ok: true }];
    const out = normalizeActivity(input);
    expect(out).not.toBe(input);
    out.reverse();
    expect(input[0].tool).toBe('a');
  });
});
