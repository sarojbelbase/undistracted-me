// Time: the Nepali calendar, typed dates, money, greetings, the calendar grid and labels.
import { adToBs, bsToAd } from '../../../app/utilities/nepaliDate.js';
import { readTyped, readTitle, withoutSpans } from '../../../app/utilities/typedDate.js';
import { CURRENCIES, formatAmount, formatMoney, moneySign } from '../../../app/data/currencies.js';
import { getGreeting } from '../../../app/data/greetings.js';
import { buildCalendarData, otherDate } from '../../../app/widgets/calendar/utils.js';
import { getDateParts } from '../../../app/widgets/dateToday/utils.js';
import { getPeriodLabel, formatDate, onDay } from '../../../app/widgets/expense/dates.js';

const T = 1798800000000; // 2027-01-01 in Kathmandu
const DAY = 86400000;
const at = (iso) => new Date(iso).getTime();
const MOMENTS = [
  T, // 2027-01-01 noon in Kathmandu is the morning in UTC
  at('2026-12-31T18:15:00.000Z'),
  at('2027-01-03T06:00:00.000Z'), // a Sunday in UTC
  at('2027-03-14T12:00:00.000Z'), // New York moves its clock
  at('2027-04-04T12:00:00.000Z'), // Auckland moves its clock
  at('2027-10-31T23:30:00.000Z'),
  at('2028-02-29T12:00:00.000Z'),
];

// ── The Nepali calendar ──────────────────────────────────────────────────────

const adDays = [];
for (let d = 0; d < 20; d += 1) adDays.push(new Date(Date.UTC(2026, 11, 25 + d)).toISOString().slice(0, 10));
const adCases = [
  ...adDays.map((iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return { args: [y, m, d] };
  }),
  { args: [1944, 1, 1] },
  { args: [1943, 12, 31] },
  { args: [2133, 4, 13] },
  { args: [2134, 1, 1] },
  { args: [2028, 2, 29] },
  { args: [2027, 13, 1] },
  { args: [2027, 2, 30] },
  { args: [2027, 0, 1] },
  { args: [2027, 1, 0] },
  { args: [2100, 6, 15] },
  { args: [2050, 12, 31] },
  { args: [2000, 2, 29] },
];

const bsCases = [
  { args: [2083, 9, 17] },
  { args: [2083, 1, 1] },
  { args: [2083, 12, 30] },
  { args: [2084, 1, 1] },
  { args: [2000, 9, 17] },
  { args: [2000, 9, 16] },
  { args: [2000, 1, 1] },
  { args: [2082, 4, 32] },
  { args: [2083, 13, 1] },
  { args: [2083, 0, 1] },
  { args: [2083, 5, 0] },
  { args: [1999, 1, 1] },
  { args: [2191, 1, 1] },
  { args: [2076, 2, 31] },
  { args: [2081, 9, 1] },
  { args: [2090, 6, 31] },
  { args: [2150, 1, 1] },
];

// ── Typed dates ──────────────────────────────────────────────────────────────

const TEXTS = [
  'tomorrow', 'next friday', '15 jan', 'Dec 12th 5am', 'Jan 31st 4.45', 'tomorrow at 17:00',
  'in 3 days', '10 Poush', 'today', 'yesterday', 'tmrw 7pm', 'Dinner with Maya Fri 7pm',
  'sun cream', 'call Tom', 'top 5', '2027-03-14 09:30', '3/4', '12/25/2027', '25-12-2027',
  'the 3rd', 'end of month', 'next weekend', 'this weekend', 'in 2 hours', 'in 30 min', 'at 5',
  '5 to 6pm', 'noon', 'midnight', 'tonight', 'this evening', 'next week', 'next month',
  'last friday', 'this friday', 'Friday', 'Sunday', 'day after tomorrow', '3 weeks from now',
  '2 months from today', 'poush 10 at 6am', '२० पुस', '10 Baisakh 2084', 'Friday\'s meeting',
  'call at 5pm', '15 jan 2028', 'Buy milk', '', '  ', '11 to 1pm', '13:45', '8.30 pm',
  '29 feb', 'dec 25 2027 9am', 'in 1 year', 'end of year', 'next year', '7 poush 2083 at 3pm',
  '31/12/2026', 'Jan 2027 plans', 'the 31st', 'this morning', 'at 9 tomorrow', 'sept 3',
];
const OPTIONS = [
  {},
  { title: true },
  { want: 'date' },
  { want: 'time' },
  { want: 'datetime', clock24: false },
  { past: true },
  { monthFirst: false },
];

const typedCases = [];
for (const text of TEXTS) {
  for (const opts of OPTIONS) typedCases.push({ args: [text, { monthFirst: true, ...opts }] });
}
for (const text of ['Dinner with Maya Fri 7pm', 'sun cream', 'call Tom', 'Sun cream Sunday', 'Meet Jan 5']) {
  typedCases.push({ args: [text, { title: true, skip: ['sun cream'], monthFirst: true }] });
}
for (const text of ['Tomorrow 7pm', 'next friday at 3', '3 to 5 in the afternoon']) {
  typedCases.push({ args: [text, { monthFirst: true }], zone: 'America/New_York', now: at('2027-03-14T12:00:00.000Z') });
  typedCases.push({ args: [text, { monthFirst: true }], zone: 'Pacific/Auckland', now: at('2027-04-04T12:00:00.000Z') });
  typedCases.push({ args: [text, { monthFirst: true }], zone: 'UTC', now: at('2027-10-31T23:30:00.000Z') });
}
for (const text of ['in 2 hours', 'in 30 min', 'tonight at 11pm', 'at 23:59']) {
  typedCases.push({ args: [text, { monthFirst: true }], zone: 'Asia/Kathmandu', now: at('2026-12-31T23:30:00.000Z') });
}
for (const text of ['3/4', '5/6 at 9am']) {
  typedCases.push({ args: [text, { monthFirst: false }] });
}
for (const text of ['Friday', 'next friday', 'Sunday', 'tomorrow']) {
  typedCases.push({ args: [text, { monthFirst: true }], now: at('2027-01-03T06:00:00.000Z') });
}
typedCases.push({ args: ['x'.repeat(301), {}] });
typedCases.push({ args: [null, {}] });

const titleCases = ['Dinner with Maya Fri 7pm', 'Sun cream', 'Buy milk', 'Pay rent on 1st', 'Lunch 12:30', 'Meet Dec 12th'];
const titles = titleCases.map((text) => ({ args: [text, { monthFirst: true }] }));

const withoutCases = [
  { args: ['Dinner with Maya Fri 7pm', [[17, 26]]] },
  { args: ['Dinner with Maya', []] },
  { args: ['Call  (  )  Tom ,', [[5, 10]]] },
  { args: ['tomorrow', [[0, 8]]] },
  { args: ['Pay rent on the 1st at 9', [[12, 22]]] },
];

// ── Money ────────────────────────────────────────────────────────────────────

const CODES = [...CURRENCIES.map((c) => c.code), 'XYZ', 'US', 'usd'];
const AMOUNTS = [0, 1, -5, 12.5, 2500, 1234567.891, 0.005, 27.15, 1e21, -0.5, 99.999, 1000];
const moneyCases = [];
for (const code of CODES) {
  for (const amount of AMOUNTS) moneyCases.push({ args: [amount, code] });
}
for (const [amount, code, digits] of [[12, 'USD', 2], [12.3456, 'NPR', 0], [5, 'EUR', 3], [-7, 'GBP', undefined], [2500, 'INR', 1]]) {
  moneyCases.push({ args: [amount, code, digits] });
}
const amountCases = [
  ...AMOUNTS.map((amount) => ({ args: [amount, 'USD'] })),
  { args: [2500, 'NPR'] },
  { args: [1.005, 'EUR'] },
  { args: [-42.1, 'XYZ'] },
  { args: [12, "UNKNOWN"] },
];
const signCases = ['USD', 'NPR', 'INR', 'EUR', 'GBP', 'JPY', 'XYZ'].map((code) => ({ args: [code] }));

// ── Greetings and dates of today ─────────────────────────────────────────────

const greetingCases = [];
for (const h of [0, 4, 5, 6, 9, 11, 12, 13, 15, 17, 18, 20, 21, 23]) {
  greetingCases.push({ args: [h] });
  greetingCases.push({ args: [h], zone: 'America/New_York', now: at('2027-03-14T12:00:00.000Z') });
}
for (const now of MOMENTS) greetingCases.push({ args: [9], now });
for (const now of MOMENTS) greetingCases.push({ args: [20], now, zone: 'Pacific/Auckland' });

const dateTodayCases = [];
for (const language of ['en', 'ne']) {
  for (const now of MOMENTS) dateTodayCases.push({ args: [language], now });
  dateTodayCases.push({ args: [language], now: at('2027-03-14T12:00:00.000Z'), zone: 'America/New_York' });
  dateTodayCases.push({ args: [language], now: at('2027-10-31T23:30:00.000Z'), zone: 'Pacific/Auckland' });
}

// ── The calendar grid ────────────────────────────────────────────────────────

const calendarCases = [];
for (const type of ['bs', 'ad']) {
  for (const offset of [0, -1, 1, -13, 13, 5, -24, 40]) {
    calendarCases.push({ args: [type, offset] });
    calendarCases.push({ args: [type, offset], now: at('2027-03-14T12:00:00.000Z'), zone: 'America/New_York' });
  }
  calendarCases.push({ args: [type, 0], now: at('2026-12-31T18:15:00.000Z'), zone: 'UTC' });
  calendarCases.push({ args: [type, 0], now: at('2027-10-31T23:30:00.000Z'), zone: 'Pacific/Auckland' });
}
calendarCases.push({ args: ['ad', 0], now: at('2028-02-29T12:00:00.000Z') });
calendarCases.push({ args: ['ad', 1], now: at('2028-01-31T12:00:00.000Z') });
const otherCases = [
  { args: ['2027-01-01', 'ad'] },
  { args: ['2027-03-14', 'ad'] },
  { args: ['2083-09-17', 'bs'] },
  { args: ['2026-12-24', 'bs'] },
  { args: ['1900-01-01', 'ad'] },
];

// ── Periods and labels ───────────────────────────────────────────────────────

const labelCases = [];
for (const range of ['week', 'month', 'year']) {
  for (const offset of [0, -1, 1, -5]) labelCases.push({ args: [range, offset] });
  labelCases.push({ args: [range, 0], now: at('2027-03-14T12:00:00.000Z'), zone: 'America/New_York' });
  labelCases.push({ args: [range, -1], now: at('2027-04-04T12:00:00.000Z'), zone: 'Pacific/Auckland' });
}
const dayCases = [
  { args: ['2027-01-01', T] },
  { args: ['2027-03-14', T + 9 * 3600000] },
  { args: ['2027-02-31', T] },
  { args: ['2027-12-31', T], zone: 'UTC' },
  { args: ['2027-03-14', at('2027-03-14T12:00:00.000Z')], zone: 'America/New_York' },
  { args: ['2027-04-04', at('2027-04-04T12:30:00.000Z')], zone: 'Pacific/Auckland' },
];
const formatDateCases = [
  ...[T, T - DAY, T - 2 * DAY, T + DAY, T - 30 * DAY, T + 7 * DAY].map((ts) => ({ args: [ts] })),
  { args: [at('2027-03-14T12:00:00.000Z')], zone: 'America/New_York', now: at('2027-03-14T12:00:00.000Z') },
  { args: [at('2027-03-13T23:59:59.000Z')], zone: 'America/New_York', now: at('2027-03-14T12:00:00.000Z') },
  { args: [at('2026-12-31T18:15:00.000Z')], now: at('2027-01-01T05:00:00.000Z') },
];

export default {
  module: 'model',
  adToBs: { fn: adToBs, cases: adCases },
  bsToAd: { fn: bsToAd, cases: bsCases },
  readTyped: { fn: readTyped, cases: typedCases },
  readTitle: { fn: readTitle, cases: titles },
  withoutSpans: { fn: withoutSpans, cases: withoutCases },
  formatMoney: { fn: formatMoney, cases: moneyCases },
  formatAmount: { fn: formatAmount, cases: amountCases },
  moneySign: { fn: moneySign, cases: signCases },
  getGreeting: { fn: getGreeting, cases: greetingCases },
  getDateParts: { fn: getDateParts, cases: dateTodayCases },
  buildCalendarData: { fn: buildCalendarData, cases: calendarCases },
  otherDate: { fn: otherDate, cases: otherCases },
  getPeriodLabel: { fn: getPeriodLabel, cases: labelCases },
  onDay: { fn: onDay, cases: dayCases },
  formatDate: { fn: formatDate, cases: formatDateCases },
};
