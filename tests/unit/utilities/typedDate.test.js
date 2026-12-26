/**
 * Typed dates: the reader behind the "type it" line of the date picker and the titles
 * of tasks, events, countdowns and special days.
 *
 * What can go wrong: a phrase read as another day than a person means, a word that is
 * no date taken out of a title, or a time put in the wrong half of the day.
 */
import { describe, expect, it } from 'vitest';
import { readTitle, readTyped, withoutSpans } from '../../../app/utilities/typedDate';

// A Friday, 10:30 in the morning. BS 2083 Poush 10.
const NOW = new Date(2026, 11, 25, 10, 30);
const brief = (found) => found && [found.date, found.time, ...(found.endTime ? [found.endDate, found.endTime] : [])].filter(Boolean).join(' ');
const field = (text, options) => brief(readTyped(text, { now: NOW, monthFirst: true, ...options }));
const title = (text, options) => {
  const found = readTitle(text, { now: NOW, monthFirst: true, ...options });
  return found && `${withoutSpans(text, found.spans)} | ${brief(found)}`;
};

describe('a date typed into a field', () => {
  it.each([
    // the two from the request
    ['Dec, 12th 5am', '2027-12-12 05:00'],
    ['Jan 31st 4.45', '2027-01-31 04:45'],
    // month and day
    ['Dec 31', '2026-12-31'],
    ['december 31st', '2026-12-31'],
    ['31 Dec', '2026-12-31'],
    ['31st of December', '2026-12-31'],
    ['Dec 25', '2026-12-25'],
    ['Dec 24', '2027-12-24'],
    ['Jan 5, 2030', '2030-01-05'],
    ['5 january 2030 at 17:00', '2030-01-05 17:00'],
    ['Fri, Jan 1', '2027-01-01'],
    ['feb 29', '2028-02-29'],
    ['27th', '2026-12-27'],
    ['the 3rd at noon', '2027-01-03 12:00'],
    ['31', '2026-12-31'],
    ['sept 4 7:30 pm', '2027-09-04 19:30'],
    // numbers
    ['2027-02-03', '2027-02-03'],
    ['2/3/2027', '2027-02-03'],
    ['27/1', '2027-01-27'],
    ['1/27/27 5pm', '2027-01-27 17:00'],
    ['27.1.2027', '2027-01-27'],
    // words
    ['today', '2026-12-25'],
    ['tomorrow at 17:00', '2026-12-26 17:00'],
    ['tom 9am', '2026-12-26 09:00'],
    ['tmrw', '2026-12-26'],
    ['tomorrow morning', '2026-12-26 09:00'],
    ['fri in the evening', '2027-01-01 19:00'],
    ['day after tomorrow', '2026-12-27'],
    ['tonight', '2026-12-25 20:00'],
    ['tonight at 9pm', '2026-12-25 21:00'],
    ['sat', '2026-12-26'],
    ['Friday', '2027-01-01'],
    ['this friday', '2026-12-25'],
    ['next Friday 3pm', '2027-01-01 15:00'],
    ['next monday', '2026-12-28'],
    ['next sat', '2027-01-02'],
    ['next week', '2026-12-28'],
    ['next month', '2027-01-01'],
    ['this weekend', '2026-12-26'],
    ['next weekend', '2027-01-02'],
    ['end of month', '2026-12-31'],
    // from now
    ['in 3 days', '2026-12-28'],
    ['+5 days', '2026-12-30'],
    ['in a week', '2027-01-01'],
    ['two weeks from now', '2027-01-08'],
    ['in 2 months at 8am', '2027-02-25 08:00'],
    ['in 2 hours', '2026-12-25 12:30'],
    ['in 45 min', '2026-12-25 11:15'],
    // the time first, and a time alone
    ['5pm tomorrow', '2026-12-26 17:00'],
    ['4.45pm on Jan 31', '2027-01-31 16:45'],
    ['6pm', '2026-12-25 18:00'],
    ['9am', '2026-12-26 09:00'],
    ['17.30', '2026-12-25 17:30'],
    ['at 11', '2026-12-25 11:00'],
    ["5 o'clock tomorrow", '2026-12-26 05:00'],
    // from and to
    ['Dec 30 5-6pm', '2026-12-30 17:00 2026-12-30 18:00'],
    ['tomorrow 11 to 1pm', '2026-12-26 11:00 2026-12-26 13:00'],
    ['tomorrow from 17:00 till 18:30', '2026-12-26 17:00 2026-12-26 18:30'],
    ['sat 10pm - 1am', '2026-12-26 22:00 2026-12-27 01:00'],
    // Nepali months
    ['15 Poush', '2026-12-30'],
    ['Baisakh 1', '2027-04-14'],
    ['पुस १५', '2026-12-30'],
    ['भोलि ५:३०', '2026-12-26 05:30'],
  ])('%s', (text, meant) => expect(field(text)).toBe(meant));

  it.each(['', 'soon', 'Dec', 'Feb 30', '13/13', 'Dec 45', '25:00', 'hello 5', '99', 'maybe'])('%s is nothing', (text) => {
    expect(field(text)).toBeNull();
  });

  it('puts an hour without am or pm in the daytime on a 12-hour clock', () => {
    const at = (text) => field(text, { clock24: false });
    expect(at('Jan 31st 4.45')).toBe('2027-01-31 16:45');
    expect(at('Jan 31st at 9')).toBe('2027-01-31 09:00');
    expect(at('Jan 31st 12.15')).toBe('2027-01-31 12:15');
    expect(at('Jan 31st 04:45')).toBe('2027-01-31 04:45');
    expect(at('Jan 31st 5 am')).toBe('2027-01-31 05:00');
  });

  it('looks back for a day that has been', () => {
    const back = (text) => field(text, { past: true, want: 'date' });
    expect(back('Dec 31')).toBe('2025-12-31');
    expect(back('Dec 12')).toBe('2026-12-12');
    expect(back('friday')).toBe('2026-12-18');
    expect(back('yesterday')).toBe('2026-12-24');
    expect(back('last monday')).toBe('2026-12-21');
    expect(back('27th')).toBe('2026-11-27');
  });

  it('reads only a time where only that is asked', () => {
    const time = (text, options) => readTyped(text, { now: NOW, want: 'time', ...options })?.time;
    expect(time('5')).toBe('05:00');
    expect(time('5', { clock24: false })).toBe('17:00');
    expect(time('4.45pm')).toBe('16:45');
    expect(time('half past')).toBeUndefined();
  });

  it('orders 3/4 as the language does', () => {
    expect(field('3/4/2027')).toBe('2027-03-04');
    expect(field('3/4/2027', { monthFirst: false })).toBe('2027-04-03');
    expect(field('13/4/2027')).toBe('2027-04-13');
  });
});

describe('a date in a title', () => {
  it.each([
    ['Dinner with Maya Dec 31st 7pm', 'Dinner with Maya | 2026-12-31 19:00'],
    ['Submit report by Friday', 'Submit report | 2027-01-01'],
    ['Call the bank tomorrow at 9', 'Call the bank | 2026-12-26 09:00'],
    ['5pm call with Asha tomorrow', 'call with Asha | 2026-12-26 17:00'],
    ['Standup 11:30am', 'Standup | 2026-12-25 11:30'],
    ['Gym sat 7am', 'Gym | 2026-12-26 07:00'],
    ['Gym on sat', 'Gym | 2026-12-26'],
    ['Jan 31st 4.45 dentist', 'dentist | 2027-01-31 04:45'],
    ['Pay rent on the 1st', 'Pay rent | 2027-01-01'],
    ['Lunch Fri 12-1pm', 'Lunch | 2027-01-01 12:00 2027-01-01 13:00'],
    ['Read Jan 5 notes on Jan 20', 'Read Jan 5 notes | 2027-01-20'],
    ['Dashain Kartik 3', 'Dashain | 2027-10-19'],
    ['Summer trip in 3 weeks', 'Summer trip | 2027-01-15'],
    ['Table for two (Dec 31, 8pm)', 'Table for two | 2026-12-31 20:00'],
    ['Tomorrow', 'Tomorrow | 2026-12-26'],
  ])('%s', (text, meant) => expect(title(text)).toBe(meant));

  it.each([
    'Buy sun cream', 'Call Tom', 'Call tom', 'Top 5 may change', 'We may 5 times', 'Order 24/7 support', 'Look at 3 flats',
    "Friday's report", 'Version 4.45', 'Buy 2 lamps', 'Push 10 commits', '20th anniversary', 'Room 221', 'Pay $5.30', 'Read 1/2 of the book',
    'March on', 'Sat with Maya', 'Yesterday song', 'Ask 5 people', 'Half marathon 21.10 km', 'Win 50% off',
  ])('%s stays as it is', (text) => expect(title(text)).toBeNull());

  it('leaves the time in the name where only a day is kept', () => {
    expect(title('Call Asha Dec 31 5pm', { want: 'date' })).toBe('Call Asha 5pm | 2026-12-31');
    expect(title('Standup 11:30am', { want: 'date' })).toBeNull();
  });

  it('says which words it read, and skips those that are to stay', () => {
    const text = 'Read Jan 5 notes on Jan 20';
    const found = readTitle(text, { now: NOW });
    expect(found.words).toBe('on Jan 20');
    expect(text.slice(...found.spans[0])).toBe('on Jan 20');
    expect(readTitle(text, { now: NOW, skip: ['on jan 20'] }).words).toBe('Jan 5');
    expect(readTitle(text, { now: NOW, skip: ['on jan 20', 'jan 5'] })).toBeNull();
  });
});
