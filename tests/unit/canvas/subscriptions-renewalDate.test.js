import { describe, it, expect } from 'vitest';
import { nextRenewalDate } from '../../../app/widgets/subscriptions/renewalDate';

describe('nextRenewalDate (SW-safe, no dayjs)', () => {
  it('keeps a future anchor as-is', () => {
    expect(nextRenewalDate('2026-12-20', 'monthly', '2026-12-01')).toBe('2026-12-20');
  });

  it('rolls a monthly anchor forward from today', () => {
    expect(nextRenewalDate('2026-09-15', 'monthly', '2026-12-01')).toBe('2026-12-15');
  });

  it('does not drift on month-end (Jan 31 -> Feb 28 -> Mar 31)', () => {
    expect(nextRenewalDate('2026-01-31', 'monthly', '2026-02-10')).toBe('2026-02-28');
    expect(nextRenewalDate('2026-01-31', 'monthly', '2026-03-01')).toBe('2026-03-31');
  });

  it('treats today as an upcoming renewal for yearly anchors', () => {
    expect(nextRenewalDate('2024-12-01', 'yearly', '2026-12-01')).toBe('2026-12-01');
  });

  it('rolls weekly and quarterly anchors', () => {
    expect(nextRenewalDate('2026-11-20', 'weekly', '2026-12-01')).toBe('2026-12-04');
    expect(nextRenewalDate('2026-06-10', 'quarterly', '2026-12-01')).toBe('2026-12-10');
  });

  it('defaults unknown cycles to monthly', () => {
    expect(nextRenewalDate('2026-09-15', 'bogus', '2026-12-01')).toBe('2026-12-15');
  });
});
