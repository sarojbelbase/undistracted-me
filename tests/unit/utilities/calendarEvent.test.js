import { describe, it, expect } from 'vitest';
import { fromGoogle, plainText, textParts } from '../../../app/utilities/calendarEvent.js';

const item = (extra) => ({
  id: 'abc',
  summary: 'Design review',
  start: { dateTime: '2026-12-24T10:00:00+05:45' },
  end: { dateTime: '2026-12-24T10:30:00+05:45' },
  htmlLink: 'https://calendar.google.com/event?eid=1',
  ...extra,
});
const guest = (email, responseStatus = 'accepted', extra = {}) => ({ email, responseStatus, ...extra });

describe('fromGoogle', () => {
  it('keeps only the old fields for a plain event', () => {
    expect(fromGoogle(item())).toEqual({
      id: 'gcal_abc',
      title: 'Design review',
      description: '',
      startDate: '2026-12-24',
      startTime: '10:00',
      endDate: '2026-12-24',
      endTime: '10:30',
      htmlLink: 'https://calendar.google.com/event?eid=1',
      meetLink: null,
      _source: 'gcal',
    });
  });

  it('reads whole days and several days as Google sends them', () => {
    const e = fromGoogle(item({ summary: '', start: { date: '2026-12-24' }, end: { date: '2027-01-03' } }));
    expect(e).toMatchObject({ title: '(No title)', startDate: '2026-12-24', startTime: '', endDate: '2027-01-03', endTime: '' });
  });

  it('keeps place, organizer, color, files, tentative and repeats', () => {
    const e = fromGoogle(item({
      location: 'Room 4',
      organizer: { email: 'ravi@example.com', displayName: 'Ravi' },
      colorId: '11',
      status: 'tentative',
      recurringEventId: 'r1',
      attachments: [{}, {}],
    }));
    expect(e).toMatchObject({ location: 'Room 4', organizer: 'Ravi', color: '#d50000', tentative: true, repeats: true, files: 2 });
  });

  it('leaves the organizer out when it is the user', () => {
    expect(fromGoogle(item({ organizer: { email: 'asha@example.com', self: true } }))).not.toHaveProperty('organizer');
  });

  it('orders guests, drops rooms and notes the answer of the user', () => {
    const e = fromGoogle(item({
      attendees: [
        guest('no@example.com', 'declined'),
        guest('wait@example.com', 'needsAction'),
        guest('asha@example.com', 'tentative', { self: true }),
        guest('yes@example.com', 'accepted', { optional: true }),
        guest('boss@example.com', 'accepted', { organizer: true, displayName: 'Boss' }),
        guest('room@resource.example.com', 'accepted', { resource: true }),
      ],
    }));
    expect(e.people.map((p) => p.name)).toEqual(['Boss', 'yes@example.com', 'asha@example.com', 'wait@example.com', 'no@example.com']);
    expect(e.people[1]).toEqual({ name: 'yes@example.com', status: 'yes', me: false, optional: true });
    expect(e.peopleCount).toEqual({ all: 5, yes: 2, no: 1, maybe: 1, waiting: 1 });
    expect(e.answer).toBe('maybe');
  });

  it('keeps 12 of 200 guests and counts them all', () => {
    const e = fromGoogle(item({ attendees: Array.from({ length: 200 }, (_, i) => guest(`g${i}@example.com`)) }));
    expect(e.people).toHaveLength(12);
    expect(e.peopleCount.all).toBe(200);
    expect(e).not.toHaveProperty('answer');
  });

  it('says nothing about guests when there are none', () => {
    const e = fromGoogle(item({ attendees: [] }));
    expect(e).not.toHaveProperty('people');
    expect(e).not.toHaveProperty('peopleCount');
  });

  it('marks a list Google cut short', () => {
    const e = fromGoogle(item({ attendeesOmitted: true, attendees: [guest('asha@example.com', 'declined', { self: true })] }));
    expect(e.peopleCount.omitted).toBe(true);
    expect(e.answer).toBe('no');
  });

  it('takes a Zoom conference from conferenceData', () => {
    const e = fromGoogle(item({
      conferenceData: {
        conferenceSolution: { name: 'Zoom Meeting' },
        entryPoints: [{ entryPointType: 'phone', uri: 'tel:1' }, { entryPointType: 'video', uri: 'https://zoom.us/j/9' }],
      },
    }));
    expect(e.call).toEqual({ name: 'Zoom Meeting', url: 'https://zoom.us/j/9' });
    expect(e.meetLink).toBeNull();
  });

  it('takes Google Meet from the hangout link', () => {
    const e = fromGoogle(item({ hangoutLink: 'https://meet.google.com/aaa-bbb-ccc' }));
    expect(e.call).toEqual({ name: 'Google Meet', url: 'https://meet.google.com/aaa-bbb-ccc' });
    expect(e.meetLink).toBe('https://meet.google.com/aaa-bbb-ccc');
  });

  it('finds a call in the place or the description', () => {
    expect(fromGoogle(item({ location: 'https://acme.zoom.us/j/123?pwd=x' })).call.name).toBe('Zoom');
    expect(fromGoogle(item({ description: 'Join: <https://teams.microsoft.com/l/meetup-join/19%3a>.' })).call.name).toBe('Microsoft Teams');
    expect(fromGoogle(item({ description: '<a href="https://acme.webex.com/meet/asha">Join here</a>' })).call)
      .toEqual({ name: 'Webex', url: 'https://acme.webex.com/meet/asha' });
  });

  it('does not take other addresses for a call', () => {
    expect(fromGoogle(item({ description: 'https://evil.example/?x=zoom.us/j/1 and https://zoom.us/pricing' }))).not.toHaveProperty('call');
  });
});

describe('plainText', () => {
  it('turns markup into lines and decodes entities', () => {
    expect(plainText('<p>Agenda &amp; notes</p><ul><li>One</li><li>Two</li></ul>A<br/>B &#8364; &lt;b&gt;'))
      .toBe('Agenda & notes\n\n\u2022 One\n\u2022 Two\nA\nB \u20AC <b>');
  });

  it('keeps addresses in angle brackets and a less than sign', () => {
    expect(plainText('Asha <asha@example.com>: 2 < 3')).toBe('Asha <asha@example.com>: 2 < 3');
  });

  it('drops scripts and styles with what is in them', () => {
    const parts = textParts('Hi<script>alert(1)</script><style>p{}</style><img src=x onerror=alert(1)> there');
    expect(parts).toEqual([{ text: 'Hi there' }]);
  });

  it('makes web links of anchors and bare addresses only', () => {
    expect(textParts('See <a href="https://example.com/a?b=1&amp;c=2">the plan</a> or https://example.com/x.')).toEqual([
      { text: 'See ' },
      { text: 'the plan', href: 'https://example.com/a?b=1&c=2' },
      { text: ' or ' },
      { text: 'https://example.com/x', href: 'https://example.com/x' },
      { text: '.' },
    ]);
  });

  it('never links a javascript address', () => {
    const parts = textParts('<a href="javascript:alert(1)">press</a> javascript:alert(2)');
    expect(parts.some((p) => p.href)).toBe(false);
    expect(parts.map((p) => p.text).join('')).toBe('press javascript:alert(2)');
  });
});
