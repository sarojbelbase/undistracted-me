import { describe, it, expect, vi, afterEach } from 'vitest';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { getTimeZoneAwareDayJsInstance } from '../../../app/utilities';

dayjs.extend(utc);
dayjs.extend(timezone);

afterEach(() => vi.useRealTimers());

describe('getTimeZoneAwareDayJsInstance (fixed UTC+5:45)', () => {
  const instants = [
    '2026-01-01T00:00:00Z', '2026-04-13T18:14:59Z', '2026-04-13T18:15:00Z',
    '2026-07-15T23:59:59Z', '2026-12-31T18:15:00Z', '2027-03-28T01:30:00Z',
  ];
  it.each(instants)('matches Asia/Kathmandu wall clock at %s', (iso) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(iso));
    const a = getTimeZoneAwareDayJsInstance();
    const b = dayjs().tz('Asia/Kathmandu');
    expect(a.format('YYYY-MM-DD HH:mm:ss d')).toBe(b.format('YYYY-MM-DD HH:mm:ss d'));
    expect(a.startOf('month').format('YYYY-MM-DD')).toBe(b.startOf('month').format('YYYY-MM-DD'));
  });
});
