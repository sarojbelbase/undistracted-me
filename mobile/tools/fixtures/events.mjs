// Events: the agenda, the labels of the widget, the add form's lengths and a Google item.
import {
  addDays, byDay, dateOf, isOver, keyOf, minutesUntil, nextToday, progressOf, spanOf, summaryOf,
} from '../../../app/widgets/events/agendaModel.js';
import {
  applyDuration, bucketLabel, calcDuration, datePrefixFor, fmt12, formatEventStartTime, formatExplicitDate,
  getDateOffset, getNextEventToShow, getTimeUntilEvent, groupEventsByBucket, isLiveNow, isPast, lengthOf, whenLabel,
} from '../../../app/widgets/events/utils.js';
import { fromGoogle, plainText, textParts, webUrl } from '../../../app/utilities/calendarEvent.js';
import { humanizeTime } from '../../../app/utilities/humanizeTime.js';

const at = (iso) => new Date(iso).getTime();
const NOW = at('2027-01-01T10:00:00+05:45'); // a Friday
const NY = at('2027-03-14T12:00:00.000Z'); // New York moves its clock

const ev = (startDate, startTime = '', endDate = '', endTime = '', more = {}) =>
  ({ id: 1798770000000, title: 'Plan', startDate, startTime, endDate, endTime, ...more });
const g = { id: 'gcal_a', _source: 'gcal' };

const EVENTS = [
  ev('2027-01-01', '09:00', '2027-01-01', '11:00'), // runs now
  ev('2027-01-01', '10:00', '2027-01-01', '10:30'),
  ev('2027-01-01', '09:00'),
  ev('2027-01-01', '09:45'), // no end, live for 30 minutes
  ev('2027-01-01', '09:30'),
  ev('2027-01-01', '10:05'),
  ev('2027-01-01', '14:30', '2027-01-01', '15:15'),
  ev('2027-01-01'),
  ev('2027-01-01', '', '2027-01-01'),
  ev('2027-01-01', '23:00', '2027-01-02', '01:00'), // over midnight
  ev('2026-12-31', '23:00', '2027-01-01', '11:00'),
  ev('2026-12-31', '22:00', '2027-01-01', '00:00'),
  ev('2026-12-30', '', '2027-01-02'),
  ev('2026-12-30', '', '2027-01-02', '', g), // Google ends the day after
  ev('2027-01-01', '', '2027-01-02', '', g),
  ev('2027-01-02'),
  ev('2027-01-02', '08:00', '2027-01-02', '09:00'),
  ev('2027-01-04', '18:00', '2027-01-04', '19:00'),
  ev('2027-01-06', '18:00'),
  ev('2027-01-08', '07:00'),
  ev('2027-01-20', '07:00'),
  ev('2027-02-03'),
  ev('2027-04-12', '12:00'),
  ev('2028-03-01', '12:00'),
  ev('2030-06-01'),
  ev('2026-12-31'),
  ev('2026-12-29', '10:00', '2026-12-29', '11:00'),
  ev('2026-12-20', '10:00'),
  ev('2026-11-20'),
  ev('2025-05-20'),
  ev(''),
  ev('', '11:00'),
  ev('', '', '', ''),
  ev('2027-01-01', '11:00', '2027-01-01', '12:00', { answer: 'no' }),
  ev('2027-01-01', '11:30', '2027-01-01', '12:00', g),
];
const one = [
  ...EVENTS.map((event) => ({ args: [event], now: NOW })),
  ...EVENTS.slice(0, 8).map((event) => ({ args: [event], now: NY, zone: 'America/New_York' })),
  { args: [ev('2027-03-14', '01:30', '2027-03-14', '03:30')], now: NY, zone: 'America/New_York' },
];
const withNow = EVENTS.map((event) => ({ args: [event, NOW] }));
withNow.push(...EVENTS.slice(0, 6).map((event) => ({ args: [event, NOW + 45 * 60000] })));

const pick = (...indexes) => indexes.map((i) => ({ ...EVENTS[i], id: i + 1 }));
const LISTS = [
  [], pick(0), pick(1), pick(5), pick(6), pick(7), pick(15), pick(17), pick(19), pick(20), pick(22), pick(25),
  pick(33), pick(33, 34), pick(34, 33, 7), pick(6, 5, 1, 0), pick(5, 6), pick(7, 8, 6), pick(9, 16, 15),
  pick(12, 13, 14), pick(26, 27, 28, 29), pick(30, 31, 32), pick(20, 17, 2), pick(3, 4), pick(16, 18, 21, 23, 24),
  EVENTS.map((e, i) => ({ ...e, id: i + 1 })),
];
const lists = LISTS.map((list) => ({ args: [list], now: NOW }));
const listsNow = [
  ...LISTS.map((list) => ({ args: [list, NOW] })),
  ...LISTS.slice(12).map((list) => ({ args: [list, NOW + 3 * 3600000] })),
];

const DAYS = [
  '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-13',
  '2027-01-15', '2027-01-25', '2027-01-31', '2027-02-01', '2027-02-14', '2027-03-01', '2027-06-30', '2027-11-01',
  '2027-12-31', '2028-01-01', '2028-02-29', '2028-08-01', '2031-01-01', '2026-12-31', '2026-12-30', '2026-12-26',
  '2026-12-24', '2026-12-19', '2026-12-05', '2026-11-30', '2026-10-01', '2026-01-15', '2025-12-31', '2020-01-01', '',
];
const days = DAYS.map((day) => ({ args: [day], now: NOW }));

const TIMES = ['', '00:00', '00:05', '01:00', '09:30', '11:59', '12:00', '12:01', '13:45', '23:59'];
const timeCases = [...TIMES, '02:00', '03:15', '04:04', '05:50', '06:30', '07:00', '08:08', '10:10', '14:00', '15:30',
  '16:45', '17:00', '18:20', '19:19', '20:00'].map((t) => ({ args: [t] }));
const durations = [];
for (const start of ['', '00:00', '09:00', '13:30', '23:00']) {
  for (const end of ['', '00:00', '09:45', '14:00', '15:30', '23:59']) {
    durations.push({ args: [start, end, '2027-01-01', '2027-01-01'] });
  }
}
durations.push({ args: ['09:00', '10:00', '2027-01-01', '2027-01-02'] }, { args: ['09:00', '10:00', '', ''] });

const lengths = [];
for (const [d, t] of [['2027-01-01', '09:00'], ['2027-01-01', '23:30'], ['2027-12-31', '23:45'], ['2027-01-01', ''], ['', '']]) {
  for (const mins of [30, 60, 120, 45, 1440, 0]) lengths.push({ args: [d, t, mins] });
}
lengths.push({ args: ['2027-03-14', '01:30', 60], zone: 'America/New_York' });

const forms = [
  {}, ...EVENTS, ev('2027-01-01', '09:00', '', '09:30'), ev('2027-01-01', '09:00', '2027-01-01', '10:00'),
  ev('2027-01-01', '23:00', '2027-01-02', '01:00'), ev('2027-01-01', '09:00', '2027-01-03', ''),
].map((event) => ({ args: [event] }));

const HUMAN = DAYS.filter(Boolean).map((day) => ({ args: [day], now: NOW }));
for (const time of ['09:00', '10:00', '10:01', '10:59', '11:00', '23:59']) HUMAN.push({ args: ['2027-01-01', { time }], now: NOW });
for (const time of ['00:00', '09:59', '10:00', '12:00']) HUMAN.push({ args: ['2027-01-02', { time }], now: NOW });
for (const time of ['09:00', '23:00']) HUMAN.push({ args: ['2026-12-31', { time }], now: NOW });
HUMAN.push({ args: ['2027-03-15', { time: '08:00' }], now: NY, zone: 'America/New_York' });

// ── Text and links ───────────────────────────────────────────────────────────

const URLS = [
  'https://meet.google.com/abc-defg-hij', 'http://example.com', 'HTTPS://Example.COM/A', '  https://example.com/a b  ',
  'https://example.com:443/x', 'http://example.com:80', 'https://example.com:8443/x?y=1#z', 'https://example.com?q=a b',
  'https://example.com/a/./b/../c', 'https://user:pw@example.com/', 'https://exämple.com/ü?ü=ü#ü', 'https://example.com/%20%',
  'https:example.com', 'https:///example.com', 'https:\\\\example.com\\a', 'ftp://example.com', 'javascript:alert(1)',
  'mailto:test@example.com', 'example.com', '/path', '', 'https://', 'http:// bad', 'https://a<b.com', 'https://example.com/"<>`{}',
  "https://example.com/?a='b\"<>", 'https://example.com/#a b"<>`', 'https://example.com:abc/', 'https://example.com:99999/',
  'https://exam\tple.com/\n', 'https://zoom.us/j/123', 'https://example.com:', 'https://[::1]:8080/', 42, null,
];

const HTML = [
  '', 'plain text', 'a\r\nb\rc', '<p>one</p><p>two</p>', 'line<br>break<br/>again<BR />', '<div>d</div><h2>h</h2>',
  '<ul><li>a</li><li>b</li></ul>', '<ol><li class="x">a</li></ol>', 'a &amp; b &lt;c&gt; &quot;d&quot; &apos; &nbsp;x',
  '&#65;&#x41;&#x1F600;&unknown;&#99999999999;&mdash;&hellip;', 'write <test@example.com> now', '<b>bold</b><!-- gone --><!DOCTYPE html>',
  '<script>alert(1)</script>safe<style>p{}</style>', '<script>never closed', '<https://example.com/a>', 'see https://example.com/x.',
  'see (https://example.com/x), then', 'https://example.com/a?b=1&c=2!', '<a href="https://example.com">Site</a>',
  "<a class='z' href='https://example.com/q?a=1&amp;b=2'><b>Bold</b> name</a> end", '<a href="javascript:alert(1)">no</a>',
  '<a href="https://example.com"></a>', '<a href="mailto:test@example.com">mail</a>', 'a\n\n\n\nb', '  spaced  \n  lines  ',
  'tab\tand\u00a0space', '<tr>row</tr><tr>two</tr>', 'two https://a.example.com https://b.example.com', 'x\u00000\u0000y',
  '<img src="https://example.com/a.png">', 'Join: https://us02web.zoom.us/j/555?pwd=1', '<table><tr><td>c</td></tr></table>',
];

const CALL_TEXTS = [
  'https://zoom.us/j/1', 'https://company.zoom.com/my/room', 'https://zoom.us/about', 'https://teams.microsoft.com/l/meetup-join/19',
  'https://teams.live.com/meet/9', 'https://meet.google.com/abc', 'https://meet.google.com/', 'https://acme.webex.com/acme/j.php?MTID=1',
  'https://webex.com/meet/a', 'nothing here',
];
const when = (a, b) => ({ start: { dateTime: a }, end: { dateTime: b } });
const item = (more = {}) => ({
  id: 'abc', summary: 'Standup', ...when('2027-01-02T09:00:00+05:45', '2027-01-02T09:30:00+05:45'), ...more,
});
const guest = (responseStatus, more = {}) => ({ email: 'test@example.com', responseStatus, ...more });
const ITEMS = [
  item(), {}, { id: 'x', start: { date: '2027-01-02' }, end: { date: '2027-01-03' } }, item({ summary: '' }),
  item({ description: '<p>Bring <a href="https://example.com">notes</a></p>' }), item({ htmlLink: 'https://calendar.google.com/e' }),
  item({ hangoutLink: 'https://meet.google.com/abc' }), item({ location: 'Room 4' }),
  ...CALL_TEXTS.map((location) => item({ location })), item({ description: 'Call at https://zoom.us/j/2' }),
  item({ conferenceData: { entryPoints: [{ entryPointType: 'phone', uri: 'tel:1' }, { entryPointType: 'video', uri: 'https://zoom.us/j/3' }] } }),
  item({ conferenceData: { conferenceSolution: { name: 'Their Room' }, entryPoints: [{ entryPointType: 'video', uri: 'https://example.com/v' }] } }),
  item({ conferenceData: { entryPoints: [{ entryPointType: 'video', uri: 'https://example.com/v' }] } }),
  item({ organizer: { self: true, email: 'test@example.com' } }), item({ organizer: { displayName: 'Maya' } }),
  ...['accepted', 'declined', 'tentative', 'needsAction', 'odd'].map((s) => item({ attendees: [guest(s, { self: true })] })),
  item({ attendees: [] }), item({ attendees: [{ resource: true, email: 'room@example.com' }] }),
  item({ attendees: [guest('declined', { displayName: 'A' }), guest('accepted', { optional: true }), guest('tentative'), guest('needsAction', { organizer: true })] }),
  item({ attendees: Array.from({ length: 15 }, (_, i) => guest(i % 2 ? 'accepted' : 'declined', { displayName: `P${i}` })), attendeesOmitted: true }),
  item({ status: 'tentative', recurringEventId: 'r', attachments: [{}, {}], colorId: '5' }),
  item({ colorId: '12', attachments: [] }),
];

export default {
  dateOf: { fn: dateOf, cases: days },
  addDays: { fn: addDays, cases: DAYS.filter(Boolean).flatMap((d) => [{ args: [d, 1] }, { args: [d, -1] }]) },
  keyOf: { fn: keyOf, cases: one },
  spanOf: { fn: (e) => spanOf(e, '2027-01-01'), cases: one },
  isOver: { fn: (e, ms) => isOver(e, new Date(ms)), cases: withNow },
  progressOf: { fn: (e, ms) => progressOf(e, new Date(ms)), cases: withNow },
  minutesUntil: { fn: (e, ms) => minutesUntil(e, new Date(ms)), cases: withNow },
  nextToday: { fn: (l, ms) => nextToday(l, new Date(ms)), cases: listsNow },
  byDay: { fn: (l, newestFirst) => byDay(l, '2027-01-01', { newestFirst }), cases: LISTS.flatMap((l) => [{ args: [l, false] }, { args: [l, true] }]) },
  summaryOf: { fn: (l, ms) => summaryOf(l, new Date(ms)), cases: listsNow },
  isPast: { fn: isPast, cases: one },
  getDateOffset: { fn: getDateOffset, cases: Array.from({ length: 26 }, (_, i) => ({ args: [i - 3], now: NOW })) },
  bucketLabel: { fn: bucketLabel, cases: days },
  groupEventsByBucket: { fn: groupEventsByBucket, cases: lists },
  applyDuration: { fn: applyDuration, cases: lengths },
  lengthOf: { fn: lengthOf, cases: forms },
  fmt12: { fn: fmt12, cases: timeCases },
  calcDuration: { fn: calcDuration, cases: durations },
  formatExplicitDate: { fn: formatExplicitDate, cases: days },
  datePrefixFor: { fn: datePrefixFor, cases: days },
  whenLabel: { fn: whenLabel, cases: one },
  isLiveNow: { fn: isLiveNow, cases: one },
  getNextEventToShow: { fn: getNextEventToShow, cases: lists },
  getTimeUntilEvent: { fn: getTimeUntilEvent, cases: one.filter((c) => c.args[0].startDate && c.args[0].startTime) },
  formatEventStartTime: { fn: formatEventStartTime, cases: one },
  humanizeTime: { fn: humanizeTime, cases: HUMAN },
  webUrl: { fn: webUrl, cases: URLS.map((u) => ({ args: [u] })) },
  textParts: { fn: textParts, cases: HTML.map((h) => ({ args: [h] })) },
  plainText: { fn: plainText, cases: HTML.map((h) => ({ args: [h] })) },
  fromGoogle: { fn: fromGoogle, cases: ITEMS.map((i) => ({ args: [i] })) },
};
