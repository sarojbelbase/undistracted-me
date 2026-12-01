/**
 * Tests for app/widgets/stock/utils.js
 * Covers: fetchChart, fetchCompanies, priceStats, fmtPrice, fmtOHL,
 *         fmtVolume, humanizeAge, buildSparklinePaths, lttb (via buildSparklinePaths)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  fetchChart,
  fetchCompanies,
  priceStats,
  fmtPrice,
  fmtOHL,
  fmtVolume,
  fmtSignedAmount,
  humanizeAge,
  buildSparklinePaths,
  weightedAverageCost,
  holdingPnl,
} from '../../../app/widgets/stock/utils';

afterEach(() => vi.restoreAllMocks());

// ─────────────────────────────────────────────────────────────────────────────
// priceStats
// ─────────────────────────────────────────────────────────────────────────────

describe('priceStats', () => {
  it('returns dir=up when ltp > prevClose', () => {
    const result = priceStats({ ltp: 110, prevClose: 100, prices: [100, 110] });
    expect(result.dir).toBe('up');
    expect(result.change).toBeCloseTo(10);
    expect(result.pct).toBeCloseTo(10);
  });

  it('returns dir=down when ltp < prevClose', () => {
    const result = priceStats({ ltp: 90, prevClose: 100, prices: [100, 90] });
    expect(result.dir).toBe('down');
    expect(result.change).toBeCloseTo(-10);
  });

  it('returns dir=flat when ltp === prevClose', () => {
    const result = priceStats({ ltp: 100, prevClose: 100, prices: [100, 100] });
    expect(result.dir).toBe('flat');
    expect(result.change).toBe(0);
    expect(result.pct).toBe(0);
  });

  it('returns zero stats for null chartData', () => {
    const result = priceStats(null);
    expect(result).toEqual({ change: 0, pct: 0, dir: 'flat' });
  });

  it('returns zero stats when prices has fewer than 2 entries', () => {
    const result = priceStats({ ltp: 100, prevClose: 90, prices: [100] });
    expect(result).toEqual({ change: 0, pct: 0, dir: 'flat' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// weightedAverageCost
// ─────────────────────────────────────────────────────────────────────────────

describe('weightedAverageCost', () => {
  it('returns the WACC for a single lot', () => {
    expect(weightedAverageCost([{ units: 10, price: 46700 }])).toBeCloseTo(46700);
  });

  it('weights multiple lots by units (the spec example)', () => {
    // 46700 × 10 + 48500 × 15 = 1,194,500 over 25 units → 47,780
    const lots = [
      { date: '2026-10-24', units: 10, price: 46700 },
      { date: '2026-11-05', units: 15, price: 48500 },
    ];
    expect(weightedAverageCost(lots)).toBeCloseTo(47780);
  });

  it('returns null for an empty array', () => {
    expect(weightedAverageCost([])).toBeNull();
  });

  it('returns null for null / undefined / non-array input', () => {
    expect(weightedAverageCost(null)).toBeNull();
    expect(weightedAverageCost(undefined)).toBeNull();
    expect(weightedAverageCost('nope')).toBeNull();
  });

  it('skips invalid lots and returns null when none contribute units', () => {
    expect(weightedAverageCost([{ units: 0, price: 100 }, { units: -1, price: 100 }])).toBeNull();
    expect(weightedAverageCost([{ units: NaN, price: 100 }])).toBeNull();
  });

  it('ignores lots with a missing price but keeps valid ones', () => {
    const lots = [
      { units: 5, price: 100 },
      { units: 5, price: undefined },
    ];
    expect(weightedAverageCost(lots)).toBeCloseTo(100);
  });

  it('coerces numeric strings for units and price', () => {
    expect(weightedAverageCost([{ units: '10', price: '46700' }])).toBeCloseTo(46700);
    expect(weightedAverageCost([
      { units: '10', price: '46700' },
      { units: '15', price: '48500' },
    ])).toBeCloseTo(47780);
  });

  it('treats an empty-string unit as missing (skipped)', () => {
    expect(weightedAverageCost([{ units: '', price: 100 }])).toBeNull();
    expect(weightedAverageCost([{ units: '', price: 100 }, { units: 5, price: 100 }])).toBeCloseTo(100);
  });

  it('rejects non-finite units and prices (Infinity / NaN / junk)', () => {
    expect(weightedAverageCost([{ units: Infinity, price: 100 }])).toBeNull();
    expect(weightedAverageCost([{ units: 10, price: Infinity }])).toBeNull();
    expect(weightedAverageCost([{ units: 'abc', price: 100 }])).toBeNull();
    expect(weightedAverageCost([{ units: 10, price: 'abc' }])).toBeNull();
  });

  it('handles a zero-total-units list without dividing by zero', () => {
    // Every lot contributes no positive units: result must be null, not NaN/Infinity.
    expect(weightedAverageCost([{ units: 0, price: 100 }])).toBeNull();
    expect(weightedAverageCost([
      { units: 0, price: 100 },
      { units: 0, price: 200 },
    ])).toBeNull();
  });

  it('does not reject a negative price (deterministic, contributes negative cost)', () => {
    expect(weightedAverageCost([{ units: 10, price: -100 }])).toBeCloseTo(-100);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// holdingPnl
// ─────────────────────────────────────────────────────────────────────────────

describe('holdingPnl', () => {
  it('computes avgCost, marketValue, pnl and pnlPct for a gain', () => {
    const lots = [
      { units: 10, price: 46700 },
      { units: 15, price: 48500 },
    ];
    const result = holdingPnl(lots, 50000);
    expect(result.totalUnits).toBe(25);
    expect(result.avgCost).toBeCloseTo(47780);
    expect(result.costBasis).toBeCloseTo(1194500);
    expect(result.marketValue).toBeCloseTo(1250000);
    expect(result.pnl).toBeCloseTo((50000 - 47780) * 25);
    expect(result.pnlPct).toBeCloseTo(((50000 - 47780) * 25) / 1194500 * 100);
  });

  it('reports a negative pnl and pnlPct when LTP is below WACC', () => {
    const lots = [{ units: 10, price: 50000 }];
    const result = holdingPnl(lots, 40000);
    expect(result.pnl).toBeCloseTo(-100000);
    expect(result.pnlPct).toBeCloseTo(-20);
  });

  it('returns a zeroed result with null avgCost for no lots', () => {
    expect(holdingPnl([], 100)).toEqual({
      totalUnits: 0, avgCost: null, costBasis: 0, marketValue: 0, pnl: 0, pnlPct: 0,
    });
    expect(holdingPnl(null, 100).totalUnits).toBe(0);
    expect(holdingPnl(undefined, 100).avgCost).toBeNull();
  });

  it('returns a zeroed pnl but still reports holdings when LTP is missing', () => {
    const result = holdingPnl([{ units: 10, price: 100 }], null);
    expect(result.totalUnits).toBe(10);
    expect(result.avgCost).toBeCloseTo(100);
    expect(result.marketValue).toBe(0);
    expect(result.pnl).toBe(0);
    expect(result.pnlPct).toBe(0);
  });

  it('ignores invalid lots', () => {
    const result = holdingPnl([{ units: 0, price: 100 }, { units: 10, price: 100 }], 110);
    expect(result.totalUnits).toBe(10);
    expect(result.pnl).toBeCloseTo(100);
  });

  it('zeroes pnl and marketValue when LTP is undefined (not just null)', () => {
    const result = holdingPnl([{ units: 10, price: 100 }], undefined);
    expect(result.totalUnits).toBe(10);
    expect(result.avgCost).toBeCloseTo(100);
    expect(result.marketValue).toBe(0);
    expect(result.pnl).toBe(0);
    expect(result.pnlPct).toBe(0);
  });

  it('treats a non-numeric LTP (NaN / junk) as missing', () => {
    const result = holdingPnl([{ units: 10, price: 100 }], 'abc');
    expect(result.marketValue).toBe(0);
    expect(result.pnl).toBe(0);
    expect(result.pnlPct).toBe(0);
  });

  it('coerces a numeric-string LTP', () => {
    const result = holdingPnl([{ units: 10, price: 100 }], '150');
    expect(result.marketValue).toBeCloseTo(1500);
    expect(result.pnl).toBeCloseTo(500);
  });

  it('reports a negative LTP as a loss', () => {
    const result = holdingPnl([{ units: 10, price: 100 }], 50);
    expect(result.pnl).toBeCloseTo(-500);
    expect(result.pnlPct).toBeCloseTo(-50);
  });

  it('never returns Infinity/NaN pnlPct on a zero cost basis', () => {
    const result = holdingPnl([{ units: 10, price: 0 }], 5);
    expect(result.avgCost).toBe(0);
    expect(result.costBasis).toBe(0);
    expect(result.pnl).toBeCloseTo(50);
    expect(result.pnlPct).toBe(0);
    expect(Number.isFinite(result.pnlPct)).toBe(true);
  });

  it('ignores lots with non-numeric units', () => {
    const result = holdingPnl([{ units: 'abc', price: 100 }, { units: 10, price: 100 }], 110);
    expect(result.totalUnits).toBe(10);
    expect(result.pnl).toBeCloseTo(100);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// fmtSignedAmount
// ─────────────────────────────────────────────────────────────────────────────

describe('fmtSignedAmount', () => {
  it('prepends a leading "+" to positive values', () => {
    expect(fmtSignedAmount(1234.5)).toMatch(/^\+/);
  });

  it('prepends a leading "-" to negative values', () => {
    expect(fmtSignedAmount(-1234.5)).toMatch(/^-/);
  });

  it('omits a sign for zero', () => {
    const out = fmtSignedAmount(0);
    expect(out).not.toMatch(/^[+-]/);
    expect(out).toContain('0');
  });

  it('returns "-" for null, undefined and NaN', () => {
    expect(fmtSignedAmount(null)).toBe('-');
    expect(fmtSignedAmount(undefined)).toBe('-');
    expect(fmtSignedAmount(NaN)).toBe('-');
  });

  it('formats a large positive value with grouping separators', () => {
    const out = fmtSignedAmount(1234567.89);
    expect(out).toMatch(/^\+/);
    // Strip grouping separators to compare the numeric content locale-agnostically.
    expect(out.replace(/[^\d.]/g, '')).toBe('1234567.89');
  });

  it('formats a large negative value with grouping separators', () => {
    const out = fmtSignedAmount(-2500000);
    expect(out).toMatch(/^-/);
    expect(out.replace(/[^\d.]/g, '')).toBe('2500000.00');
  });

  it('coerces a numeric string', () => {
    expect(fmtSignedAmount('250')).toMatch(/^\+/);
    expect(fmtSignedAmount('-250')).toMatch(/^-/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// fmtPrice
// ─────────────────────────────────────────────────────────────────────────────

describe('fmtPrice', () => {
  it('returns "-" for null', () => {
    expect(fmtPrice(null)).toBe('-');
  });

  it('returns "-" for undefined', () => {
    expect(fmtPrice(undefined)).toBe('-');
  });

  it('formats a number to 2 decimal places', () => {
    const formatted = fmtPrice(1234.5);
    expect(formatted).toMatch(/1,234\.50|1\.234,50/); // different locales
    // Just ensure it contains the number somehow
    expect(formatted).toContain('1');
    expect(formatted).toContain('4');
  });

  it('formats an integer by padding with .00', () => {
    const formatted = fmtPrice(500);
    expect(formatted).toContain('00'); // 500.00 has trailing 00
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// fmtOHL
// ─────────────────────────────────────────────────────────────────────────────

describe('fmtOHL', () => {
  it('returns "-" for null', () => {
    expect(fmtOHL(null)).toBe('-');
  });

  it('formats to 1 decimal place', () => {
    const formatted = fmtOHL(1234.56);
    // Should contain .6 (rounded to 1dp from 1234.56 → 1234.6)
    expect(formatted).toContain('6');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// fmtVolume
// ─────────────────────────────────────────────────────────────────────────────

describe('fmtVolume', () => {
  it('returns "-" for null', () => {
    expect(fmtVolume(null)).toBe('-');
  });

  it('returns "-" for NaN', () => {
    expect(fmtVolume(NaN)).toBe('-');
  });

  it('returns K suffix for thousands', () => {
    expect(fmtVolume(5000)).toBe('5.0K');
  });

  it('returns M suffix for millions', () => {
    expect(fmtVolume(2_500_000)).toBe('2.5M');
  });

  it('returns B suffix for billions', () => {
    expect(fmtVolume(1_000_000_000)).toBe('1.0B');
  });

  it('returns raw number for < 1000', () => {
    expect(fmtVolume(42)).toBe('42');
  });

  it('handles negative volumes via Math.abs', () => {
    expect(fmtVolume(-5000)).toBe('-5.0K');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// humanizeAge
// ─────────────────────────────────────────────────────────────────────────────

describe('humanizeAge', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('returns null for null input', () => {
    expect(humanizeAge(null)).toBeNull();
  });

  it('returns null for undefined input', () => {
    expect(humanizeAge(undefined)).toBeNull();
  });

  it('returns "just now" for very recent timestamps (< 5s)', () => {
    const now = Date.now();
    vi.setSystemTime(new Date(now + 2000));
    expect(humanizeAge(now)).toBe('just now');
  });

  it('returns "just now" for 30s old timestamp (< 60s threshold)', () => {
    const now = Date.now();
    vi.setSystemTime(new Date(now + 30000));
    expect(humanizeAge(now)).toBe('just now');
  });

  it('returns minutes ago for 2m old timestamp', () => {
    const now = Date.now();
    vi.setSystemTime(new Date(now + 2 * 60 * 1000));
    expect(humanizeAge(now)).toBe('2m ago');
  });

  it('returns hours ago for 3h old timestamp', () => {
    const now = Date.now();
    vi.setSystemTime(new Date(now + 3 * 3600 * 1000));
    expect(humanizeAge(now)).toBe('3h ago');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// buildSparklinePaths
// ─────────────────────────────────────────────────────────────────────────────

describe('buildSparklinePaths', () => {
  it('returns empty strings for null prices', () => {
    const { line, area } = buildSparklinePaths(null);
    expect(line).toBe('');
    expect(area).toBe('');
  });

  it('returns empty strings for single-value array', () => {
    const { line, area } = buildSparklinePaths([100]);
    expect(line).toBe('');
    expect(area).toBe('');
  });

  it('returns non-empty path strings for valid data', () => {
    const prices = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 5) * 10);
    const { line, area } = buildSparklinePaths(prices);
    expect(line.length).toBeGreaterThan(0);
    expect(area.length).toBeGreaterThan(0);
  });

  it('path starts with "M"', () => {
    const prices = Array.from({ length: 60 }, (_, i) => 100 + i);
    const { line } = buildSparklinePaths(prices);
    expect(line.startsWith('M')).toBe(true);
  });

  it('flat prices produce a path (minimum range enforcement)', () => {
    const prices = Array(60).fill(100);
    const { line } = buildSparklinePaths(prices);
    expect(line.length).toBeGreaterThan(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// fetchChart: mocked fetch
// ─────────────────────────────────────────────────────────────────────────────

const makeMockOHLCV = (length = 5) => ({
  s: 'ok',
  c: Array.from({ length }, (_, i) => 100 + i),
  o: Array.from({ length }, () => 99),
  h: Array.from({ length }, () => 105),
  l: Array.from({ length }, () => 95),
  v: Array.from({ length }, () => 50000),
  t: Array.from({ length }, (_, i) => i * 86400),
});

describe('fetchChart', () => {
  it('returns normalized chart data on success', async () => {
    const mock = makeMockOHLCV(5);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mock),
    }));

    const result = await fetchChart('NABIL');
    expect(result).not.toBeNull();
    expect(result.ltp).toBe(104);           // c[4]
    expect(result.prevClose).toBe(103);     // c[3]
    expect(result.prices).toEqual(mock.c);
  });

  it('returns null when s !== "ok"', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ s: 'error', c: [100, 101] }),
    }));
    expect(await fetchChart('NABIL')).toBeNull();
  });

  it('returns null when c has fewer than 2 entries', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ s: 'ok', c: [100] }),
    }));
    expect(await fetchChart('NABIL')).toBeNull();
  });

  it('returns null when c is not an array', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ s: 'ok', c: null }),
    }));
    expect(await fetchChart('NABIL')).toBeNull();
  });

  it('throws on HTTP error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(fetchChart('NABIL')).rejects.toThrow('HTTP 500');
  });

  it('includes volume in the returned data', async () => {
    const mock = makeMockOHLCV(3);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mock),
    }));
    const result = await fetchChart('NABIL');
    expect(result.volume).toBe(50000);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// fetchCompanies: mocked fetch
// ─────────────────────────────────────────────────────────────────────────────

describe('fetchCompanies', () => {
  it('returns a mapped list of companies on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        result: [
          { stockSymbol: 'NABIL', companyName: 'Nabil Bank', sectorName: 'Commercial Banks' },
          { stockSymbol: 'NIC', companyName: 'NIC Asia Bank', sectorName: 'Commercial Banks' },
        ],
      }),
    }));

    const companies = await fetchCompanies();
    expect(companies).toHaveLength(2);
    expect(companies[0]).toEqual({ symbol: 'NABIL', name: 'Nabil Bank', sector: 'Commercial Banks' });
  });

  it('filters out entries with no symbol', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        result: [
          { stockSymbol: '', companyName: 'No Symbol', sectorName: 'Test' },
          { stockSymbol: 'VALID', companyName: 'Valid Co', sectorName: 'Test' },
        ],
      }),
    }));
    const companies = await fetchCompanies();
    expect(companies).toHaveLength(1);
    expect(companies[0].symbol).toBe('VALID');
  });

  it('returns empty array when result is null', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ result: null }),
    }));
    expect(await fetchCompanies()).toEqual([]);
  });

  it('throws on HTTP error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }));
    await expect(fetchCompanies()).rejects.toThrow('HTTP 403');
  });
});
