import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import React from 'react';
import { Agenda } from '../../../app/widgets/events/Agenda';
import { byDay, isOver, spanOf, summaryOf } from '../../../app/widgets/events/agendaModel';
import { initialsOf, matches, placeOf } from '../../../app/widgets/events/agendaText';

const NOW = new Date('2026-12-24T14:05:00');

const timed = (id, day, from, to, extra = {}) => ({
  id, title: id, startDate: day, startTime: from, endDate: day, endTime: to, _source: 'gcal', ...extra,
});
const whole = (id, first, end, extra = {}) => ({
  id, title: id, startDate: first, startTime: '', endDate: end, endTime: '', _source: 'gcal', ...extra,
});

const running = timed('Sync', '2026-12-24', '14:00', '14:45', {
  call: { name: 'Google Meet', url: 'https://meet.google.com/abc' },
  people: [
    { name: 'Ravi Shrestha', status: 'yes', me: false, optional: false },
    { name: 'asha@example.com', status: 'waiting', me: true, optional: false },
  ],
  peopleCount: { all: 7, yes: 4, maybe: 1, waiting: 2, no: 0 },
  answer: 'waiting',
});
const soon = timed('Review', '2026-12-24', '14:30', '15:00', { location: 'Room 4', meetLink: 'https://meet.google.com/r' });
const declined = timed('Demo', '2026-12-24', '15:30', '16:00', { answer: 'no' });

describe('when an event is', () => {
  it('takes the day before as the last day of a Google whole day event', () => {
    expect(spanOf(whole('a', '2026-12-24', '2027-01-03'), '2026-12-24')).toMatchObject({ last: '2027-01-02', days: 10 });
    expect(spanOf(whole('b', '2026-12-24', '2026-12-25'), '2026-12-24')).toMatchObject({ last: '2026-12-24', days: 1 });
  });

  it('takes the end of an own event as its last day', () => {
    expect(spanOf(whole('a', '2026-12-24', '2026-12-26', { _source: 'local' }), '2026-12-24').last).toBe('2026-12-26');
  });

  it('keeps a running event of several days out of the past', () => {
    expect(isOver(whole('a', '2026-12-22', '2026-12-25'), NOW)).toBe(false);
    expect(isOver(whole('b', '2026-12-22', '2026-12-24'), NOW)).toBe(true);
    expect(isOver(running, NOW)).toBe(false);
  });
});

describe('byDay', () => {
  it('splits by first day, whole days first', () => {
    const tomorrow = timed('Later', '2026-12-25', '09:00', '10:00');
    const allDay = whole('Leave', '2026-12-24', '2027-01-03');
    const days = byDay([tomorrow, soon, running, allDay], '2026-12-24');
    expect(days.map((d) => d.day)).toEqual(['2026-12-24', '2026-12-25']);
    expect(days[0].events.map((e) => e.id)).toEqual(['Leave', 'Sync', 'Review']);
  });

  it('turns the days around for the past', () => {
    const days = byDay([timed('a', '2026-12-01', '09:00', '10:00'), timed('b', '2026-12-02', '09:00', '10:00')], '2026-12-24', { newestFirst: true });
    expect(days.map((d) => d.day)).toEqual(['2026-12-02', '2026-12-01']);
  });
});

describe('summaryOf', () => {
  it('counts what is left today and says when the next one is', () => {
    expect(summaryOf([running, soon, declined], NOW)).toBe('2 events left today, next in 25 min');
  });

  it('names the next day when today is done', () => {
    expect(summaryOf([timed('a', '2026-12-28', '10:00', '11:00')], NOW)).toBe('Nothing more today, next on Monday');
    expect(summaryOf([timed('a', '2026-12-25', '10:00', '11:00')], NOW)).toBe('Nothing more today, next tomorrow');
    expect(summaryOf([], NOW)).toBe('Nothing more today');
  });
});

describe('words of an event', () => {
  it('leaves web addresses out of the place', () => {
    expect(placeOf({ location: 'Room 4, https://zoom.us/j/1' })).toBe('Room 4');
    expect(placeOf({ location: 'https://zoom.us/j/1' })).toBe('');
  });

  it('makes initials from a name or an address', () => {
    expect(initialsOf('Ravi Shrestha')).toBe('RS');
    expect(initialsOf('asha.karki@example.com')).toBe('AK');
  });

  it('searches place, people and description', () => {
    const event = { title: 'x', location: 'Thamel', people: [{ name: 'Mina' }], description: '<b>Budget</b>' };
    for (const query of ['thamel', 'mina', 'budget']) expect(matches(event, query)).toBe(true);
    expect(matches(event, 'zzz')).toBe(false);
  });
});

describe('Agenda', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  const draw = (upcoming, extra = {}) => render(
    <Agenda upcoming={upcoming} past={[]} all={upcoming} onEdit={vi.fn()} onRemove={vi.fn()} {...extra} />,
  );
  const row = (title) => screen.getByText(title).closest('li');

  it('marks the running event and offers to join it', () => {
    draw([running, soon]);
    expect(within(row('Sync')).getByText('Now, ends 2:45 PM')).toBeTruthy();
    const join = within(row('Sync')).getByRole('button', { name: 'Join Sync' });
    expect(join.className).not.toContain('row-actions');
    expect(within(row('Sync')).getByText('Not answered')).toBeTruthy();
    expect(within(row('Sync')).getByText('+5')).toBeTruthy();
  });

  it('says how soon the next one is and keeps its Join for hover until 10 minutes before', () => {
    draw([running, soon]);
    expect(within(row('Review')).getByText('in 25 min')).toBeTruthy();
    expect(within(row('Review')).getByRole('button', { name: 'Join Review' }).className).toContain('row-actions');
    act(() => {
      vi.setSystemTime(new Date('2026-12-24T14:20:00'));
      vi.advanceTimersByTime(2000);
    });
    expect(within(row('Review')).getByRole('button', { name: 'Join Review' }).className).not.toContain('row-actions');
  });

  it('says a declined event is declined', () => {
    draw([declined]);
    expect(row('Demo').className).toContain('agd-item--declined');
    expect(within(row('Demo')).getByText('Declined')).toBeTruthy();
  });

  it('opens one row at a time, from a button that names what it opens', () => {
    draw([running, soon]);
    const sync = row('Sync').querySelector('.agd-main');
    const review = row('Review').querySelector('.agd-main');
    // A real button, so Enter and Space press it.
    expect(sync.tagName).toBe('BUTTON');
    expect(sync.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(sync);
    expect(sync.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(sync.getAttribute('aria-controls'));
    expect(panel.hidden).toBe(false);
    expect(within(panel).getByText('4 yes, 1 maybe, 2 no answer')).toBeTruthy();
    expect(within(panel).getByText('No answer')).toBeTruthy();
    fireEvent.click(review);
    expect(sync.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('link', { name: 'Room 4' }).getAttribute('href'))
      .toBe('https://www.google.com/maps/search/?api=1&query=Room%204');
  });
});
