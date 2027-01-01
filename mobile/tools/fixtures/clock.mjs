// Clock, date and progress: the clock's time and zone time, the date of today and the day,
// week, month and year progress, as the widgets compute them.
import { getTimeParts, getTimeInZone } from '../../../app/widgets/clock/utils.js';
import { getDateParts } from '../../../app/widgets/dateToday/utils.js';
import { getProgress } from '../../../app/widgets/progress/utils.js';

const at = (iso) => new Date(iso).getTime();

// Instants spread over the day and the year, so each zone shows other hours and other greetings.
const MOMENTS = [
  at('2026-12-31T18:15:00.000Z'), // 00:00 in Kathmandu (the void hours)
  at('2027-01-01T00:30:00.000Z'), // morning in Nepal, early in New York
  at('2027-01-01T06:59:00.000Z'), // 12:44 in Nepal
  at('2027-01-01T11:30:00.000Z'), // afternoon in Nepal
  at('2027-01-01T17:45:00.000Z'), // evening in Nepal
  at('2027-01-01T23:59:00.000Z'), // the last minute of the day in UTC
  at('2027-03-14T06:30:00.000Z'), // New York moves its clock today
  at('2027-06-30T12:00:00.000Z'), // mid year
  at('2027-12-31T11:00:00.000Z'), // the last day of the year
];

const ZONES = ['Asia/Kathmandu', 'America/New_York', 'Pacific/Auckland', 'Asia/Tokyo'];

// ── The clock ────────────────────────────────────────────────────────────────

const timePartsCases = [];
for (const zone of ZONES) {
  for (const now of MOMENTS.slice(0, 5)) {
    timePartsCases.push({ args: ['12h'], now, zone });
  }
}
for (const now of MOMENTS) timePartsCases.push({ args: ['24h'], now });
timePartsCases.push({ args: ['24h'], now: MOMENTS[6], zone: 'America/New_York' });
timePartsCases.push({ args: ['12h'], now: MOMENTS[6], zone: 'America/New_York' });

const zoneTimeCases = [];
for (const tz of ['America/New_York', 'Asia/Kathmandu', 'Asia/Tokyo', 'Europe/London', 'Australia/Sydney', 'Pacific/Auckland']) {
  for (const format of ['12h', '24h']) {
    zoneTimeCases.push({ args: [tz, format], now: MOMENTS[1] });
  }
}
zoneTimeCases.push({ args: ['America/New_York', '12h'], now: MOMENTS[6], zone: 'Asia/Kathmandu' });
zoneTimeCases.push({ args: ['America/New_York', '24h'], now: MOMENTS[6], zone: 'Asia/Kathmandu' });
zoneTimeCases.push({ args: ['Australia/Sydney', '12h'], now: MOMENTS[6], zone: 'America/New_York' });
zoneTimeCases.push({ args: ['Bad/Zone', '12h'], now: MOMENTS[2] }); // an unknown zone shows the phone's time
zoneTimeCases.push({ args: ['Bad/Zone', '24h'], now: MOMENTS[5], zone: 'America/New_York' });
zoneTimeCases.push({ args: ['Asia/Kolkata', '12h'], now: MOMENTS[3], zone: 'Europe/Berlin' });

// ── The date of today ────────────────────────────────────────────────────────

const dateCases = [];
for (const language of ['en', 'ne']) {
  for (const now of MOMENTS) dateCases.push({ args: [language], now });
}
// The Nepal date while the phone is in New York, and the reverse.
dateCases.push({ args: ['ne'], now: at('2027-01-01T03:30:00.000Z'), zone: 'America/New_York' });
dateCases.push({ args: ['ne'], now: at('2027-01-01T18:30:00.000Z'), zone: 'America/New_York' });
dateCases.push({ args: ['en'], now: at('2027-01-01T18:30:00.000Z'), zone: 'America/New_York' });
dateCases.push({ args: ['en'], now: at('2027-01-01T18:30:00.000Z'), zone: 'Asia/Kathmandu' });
dateCases.push({ args: ['ne'], now: at('2027-04-13T18:30:00.000Z'), zone: 'Asia/Kathmandu' }); // a Nepali new year eve
dateCases.push({ args: ['ne'], now: at('2027-04-14T00:30:00.000Z'), zone: 'Asia/Kathmandu' });

// ── Progress ─────────────────────────────────────────────────────────────────

const progressCases = [];
const PERIODS = ['day', 'week', 'month', 'year'];
const CALENDARS = ['ad', 'bs'];
for (const period of PERIODS) {
  for (const calendar of CALENDARS) {
    for (const now of [MOMENTS[1], MOMENTS[2], MOMENTS[7], MOMENTS[8]]) {
      progressCases.push({ args: [period, calendar], now });
    }
  }
}
for (const period of PERIODS) progressCases.push({ args: [period, 'ad'], now: MOMENTS[6], zone: 'America/New_York' });
for (const period of PERIODS) progressCases.push({ args: [period, 'bs'], now: MOMENTS[6], zone: 'America/New_York' });
progressCases.push({ args: ['week', 'ad'], now: at('2027-01-03T23:59:00.000Z') }); // the Sunday end of a week
progressCases.push({ args: ['week', 'ad'], now: at('2026-12-28T00:00:00.000Z'), zone: 'Asia/Kathmandu' }); // a Monday
progressCases.push({ args: ['week', 'bs'], now: at('2027-01-04T06:00:00.000Z'), zone: 'Asia/Kathmandu' });
progressCases.push({ args: ['month', 'bs'], now: at('2027-04-13T18:30:00.000Z'), zone: 'Asia/Kathmandu' });
progressCases.push({ args: ['month', 'bs'], now: at('2027-04-14T00:30:00.000Z'), zone: 'Asia/Kathmandu' });
progressCases.push({ args: ['year', 'bs'], now: at('2027-04-14T00:30:00.000Z'), zone: 'Asia/Kathmandu' });
progressCases.push({ args: ['year', 'bs'], now: at('2027-04-13T18:14:00.000Z'), zone: 'Asia/Kathmandu' });
progressCases.push({ args: ['day', 'bs'], now: MOMENTS[5], zone: 'Asia/Kathmandu' });
progressCases.push({ args: ['day', 'system'], now: MOMENTS[3] });
progressCases.push({ args: ['year', 'system'], now: MOMENTS[3] });
progressCases.push({ args: ['hour', 'ad'], now: MOMENTS[3] }); // an unknown period is shown as a day
progressCases.push({ args: ['day', 'ad'], now: at('2027-01-01T00:00:00.000Z'), zone: 'Asia/Kathmandu' });
progressCases.push({ args: ['month', 'ad'], now: at('2027-02-28T23:59:00.000Z'), zone: 'Asia/Kathmandu' });
progressCases.push({ args: ['year', 'ad'], now: at('2028-02-29T12:00:00.000Z') }); // a leap year
progressCases.push({ args: ['year', 'bs'], now: at('2100-06-15T12:00:00.000Z') }); // outside the Nepali table

export default {
  getTimeParts: {
    fn: (format) => getTimeParts(format),
    cases: timePartsCases,
  },
  getTimeInZone: {
    fn: (tz, format) => {
      // The label of a zone waits for the zone table, which the fixtures do not load.
      const { time, period } = getTimeInZone(tz, format);
      return { time, period };
    },
    cases: zoneTimeCases,
  },
  getDateParts: {
    fn: (language) => getDateParts(language),
    cases: dateCases,
  },
  getProgress: {
    fn: (period, calendar) => getProgress(period, calendar),
    cases: progressCases,
  },
};
