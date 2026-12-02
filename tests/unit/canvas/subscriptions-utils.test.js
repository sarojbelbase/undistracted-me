import { describe, it, expect } from 'vitest';
import dayjs from 'dayjs';
import {
  nextRenewal,
  computeRows,
  formatIn,
  chipTone,
  fmtMoney,
  totalsByCurrency,
  formatTotals,
  colorFor,
  CURRENCIES,
  CYCLES,
  MAX_ROWS,
} from '../../../app/widgets/subscriptions/utils';

describe('nextRenewal', () => {
  const now = (d) => dayjs(d);

  it('keeps a future anchor as-is', () => {
    expect(nextRenewal('2026-12-20', 'monthly', now('2026-12-01')).format('YYYY-MM-DD')).toBe('2026-12-20');
  });

  it('rolls a monthly anchor forward from today', () => {
    expect(nextRenewal('2026-09-15', 'monthly', now('2026-12-01')).format('YYYY-MM-DD')).toBe('2026-12-15');
  });

  it('does not drift on month-end (Jan 31 -> Feb 28 -> Mar 31)', () => {
    expect(nextRenewal('2026-01-31', 'monthly', now('2026-02-10')).format('YYYY-MM-DD')).toBe('2026-02-28');
    expect(nextRenewal('2026-01-31', 'monthly', now('2026-03-01')).format('YYYY-MM-DD')).toBe('2026-03-31');
  });

  it('treats today as an upcoming renewal for yearly anchors', () => {
    expect(nextRenewal('2024-12-01', 'yearly', now('2026-12-01')).format('YYYY-MM-DD')).toBe('2026-12-01');
  });

  it('rolls weekly and quarterly anchors', () => {
    expect(nextRenewal('2026-11-20', 'weekly', now('2026-12-01')).format('YYYY-MM-DD')).toBe('2026-12-04');
    expect(nextRenewal('2026-06-10', 'quarterly', now('2026-12-01')).format('YYYY-MM-DD')).toBe('2026-12-10');
  });
});

describe('formatIn', () => {
  it('maps days-away to a human label', () => {
    expect(formatIn(0)).toBe('Today');
    expect(formatIn(1)).toBe('Tomorrow');
    expect(formatIn(5)).toBe('in 5 days');
    expect(formatIn(21)).toBe('in 3 weeks');
    expect(formatIn(150)).toBe('in 5 months');
    expect(formatIn(400)).toBe('Next Year');
  });
});

describe('chipTone', () => {
  it('buckets days-away into urgency tiers', () => {
    expect(chipTone(0)).toBe('today');
    expect(chipTone(1)).toBe('soon');
    expect(chipTone(7)).toBe('near');
    expect(chipTone(8)).toBe('far');
  });
});

describe('computeRows', () => {
  it('sorts paused last, then by days away', () => {
    const rows = computeRows(
      [
        { id: 'a', name: 'Far', amount: 1, currency: 'USD', cycle: 'monthly', startDate: '2026-12-20', paused: false },
        { id: 'b', name: 'Near', amount: 1, currency: 'USD', cycle: 'monthly', startDate: '2026-12-02', paused: false },
        { id: 'c', name: 'Paused', amount: 1, currency: 'USD', cycle: 'monthly', startDate: '2026-12-01', paused: true },
      ],
      dayjs('2026-12-01'),
    );
    expect(rows.map((r) => r.name)).toEqual(['Near', 'Far', 'Paused']);
  });
});

describe('fmtMoney', () => {
  it('formats integers without decimals and others with two', () => {
    expect(fmtMoney(10, 'USD')).toMatch(/10/);
    expect(fmtMoney(10.5, 'USD')).toMatch(/10\.50/);
  });
});

describe('totalsByCurrency', () => {
  it('sums monthly equivalents per currency, skipping paused', () => {
    const totals = totalsByCurrency([
      { id: 'a', name: 'A', amount: 10, currency: 'USD', cycle: 'monthly', startDate: '2026-12-01', paused: false },
      { id: 'b', name: 'B', amount: 120, currency: 'USD', cycle: 'yearly', startDate: '2026-12-01', paused: false },
      { id: 'c', name: 'C', amount: 500, currency: 'NPR', cycle: 'monthly', startDate: '2026-12-01', paused: true },
    ]);
    expect(Math.round(totals.USD * 100) / 100).toBe(20);
    expect(totals.NPR).toBeUndefined();
  });
});

describe('formatTotals', () => {
  it('joins currencies with a separator', () => {
    expect(formatTotals({ USD: 20 })).toContain('20');
  });
});

describe('colorFor', () => {
  it('uses the preset colour when set, else a deterministic palette colour', () => {
    expect(colorFor({ presetId: 'netflix', name: 'Netflix' })).toBe('#E50914');
    const c = colorFor({ presetId: null, name: 'Some Service' });
    expect(c).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe('constants', () => {
  it('exposes the expected currencies, cycles and max rows', () => {
    expect(CURRENCIES).toEqual(['USD', 'NPR', 'INR', 'EUR', 'GBP']);
    expect(CYCLES.map((c) => c.id)).toEqual(['weekly', 'monthly', 'quarterly', 'yearly']);
    expect(MAX_ROWS).toBe(3);
  });
});
