/** What the smallest cards say and what counts as a link. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { linkFrom } from '../../../app/utilities/sanitize';
import { whenLabel } from '../../../app/widgets/events/utils';

describe('when an event is', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-05-10T10:00:00') }));
  afterEach(() => vi.useRealTimers());

  it.each([
    [{ startDate: '2026-05-10', startTime: '09:50' }, 'Now'],
    [{ startDate: '2026-05-10', startTime: '14:30' }, '2:30 PM'],
    [{ startDate: '2026-05-10' }, 'Today'],
    [{ startDate: '2026-05-11', startTime: '14:30' }, 'Tomorrow, 2:30 PM'],
    [{ startDate: '2026-05-11' }, 'Tomorrow'],
  ])('%o is "%s"', (event, label) => expect(whenLabel(event)).toBe(label));
});

describe('a link somebody typed', () => {
  it.each([
    ['github.com', 'https://github.com/'],
    [' https://github.com/pulls ', 'https://github.com/pulls'],
    ['http://192.168.1.1', 'http://192.168.1.1/'],
    ['localhost:3000', 'http://localhost:3000/'],
    ['http://wiki/start', 'http://wiki/start'],
    ['github', ''],
    ['my site', ''],
    ['javascript:alert(1)', ''],
    ['', ''],
  ])('"%s" is "%s"', (typed, link) => expect(linkFrom(typed)).toBe(link));
});
