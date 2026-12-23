import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const loads = vi.hoisted(() => ({ quotes: 0, facts: 0 }));

vi.mock('../../../app/data/quotes', () => {
  loads.quotes += 1;
  return {
    QUOTES: [
      { text: 'Q0', author: 'A0', category: 'c' },
      { text: 'Q1', author: 'A1', category: 'c' },
      { text: 'Q2', author: 'A2', category: 'c' },
    ],
  };
});
vi.mock('../../../app/data/facts', () => {
  loads.facts += 1;
  return { FACTS: [{ text: 'F0', category: 'x' }, { text: 'F1', category: 'y' }] };
});

import {
  useDailyPicks,
  dayIndex,
  dailysCacheKey,
  pickForDay,
  pickShort,
  SHORT_LINE,
} from '../../../app/widgets/dailys/useDailyPicks';

describe('useDailyPicks', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('picks by UTC day number, as the widget always did', () => {
    expect(pickForDay(['a', 'b', 'c'], 7)).toBe('b');
    expect(dayIndex(86_400_000 * 5 + 10)).toBe(5);
    expect(dailysCacheKey(0)).toBe('dailys_today_1970-01-01');
  });

  it('finds the next short line for tiles too small for today’s', () => {
    const long = { text: 'x'.repeat(SHORT_LINE + 1) };
    const short = { text: 'short' };
    expect(pickShort([long, long, short], 0)).toBe(short);
    expect(pickShort([short, long], 1)).toBe(short);
    expect(pickShort([long, long], 1)).toBe(long);
  });

  it('reads a cached pick for today without importing either data set', () => {
    const picks = { quote: { text: 'cached quote' }, fact: { text: 'cached fact' } };
    localStorage.setItem(dailysCacheKey(dayIndex()), JSON.stringify(picks));
    const { result } = renderHook(() => useDailyPicks());
    expect(result.current).toEqual(picks);
    expect(loads.quotes).toBe(0);
    expect(loads.facts).toBe(0);
  });

  it('does not import anything when disabled and nothing is cached', async () => {
    const { result } = renderHook(() => useDailyPicks(false));
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current).toBeNull();
    expect(loads.quotes).toBe(0);
  });

  it('imports once on a cache miss, caches today and drops older days', async () => {
    localStorage.setItem('dailys_today_2000-01-01', '{"quote":{"text":"old"},"fact":{"text":"old"}}');
    const day = dayIndex();
    const { result } = renderHook(() => useDailyPicks());
    expect(result.current).toBeNull();
    await waitFor(() => expect(result.current).not.toBeNull());
    expect(result.current.quote.text).toBe(`Q${day % 3}`);
    expect(result.current.fact.text).toBe(`F${day % 2}`);
    expect(JSON.parse(localStorage.getItem(dailysCacheKey(day)))).toEqual(result.current);
    expect(localStorage.getItem('dailys_today_2000-01-01')).toBeNull();
    expect(loads.quotes).toBe(1);
    expect(loads.facts).toBe(1);
  });

  it('ignores a corrupt cache entry and loads instead', async () => {
    localStorage.setItem(dailysCacheKey(dayIndex()), 'not json');
    const { result } = renderHook(() => useDailyPicks());
    await waitFor(() => expect(result.current?.quote?.text).toMatch(/^Q/));
  });
});
