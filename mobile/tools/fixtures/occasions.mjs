// Special days: the next occurrence of a month and day, the count of days, the list
// that is shown, and the words and avatar colors.
import { nextOccurrence, daysAway, computeUpcoming, occasionTitle, typeLabel, avatarColor, avatarLetter } from '../../../app/widgets/occasions/utils.js';

const T = 1798800000000; // 2027-01-01 in Kathmandu
const DAY = 86400000;
const at = (iso) => new Date(iso).getTime();

const nextCases = [
  { args: [1, 1] },
  { args: [12, 31] },
  { args: [12, 25] },
  { args: [2, 29] },
  { args: [2, 28] },
  { args: [2, 30] },
  { args: [4, 31] },
  { args: [13, 1] },
  { args: [0, 0] },
  { args: [1, 0] },
  { args: [1, 32] },
  { args: [1.9, 2.9] },
  { args: ['3', '4'] },
  { args: [NaN, NaN] },
  { args: [2, 29], now: at('2028-02-28T10:00:00') },
  { args: [2, 29], now: at('2028-03-01T10:00:00') },
  { args: [12, 31], now: at('2027-12-31T23:59:59') },
  { args: [12, 31], now: at('2028-01-01T00:00:00') },
  { args: [6, 15], zone: 'America/New_York' },
];

const daysCases = [
  { args: [T] },
  { args: [T + DAY] },
  { args: [T - DAY] },
  { args: [T + 5 * DAY + 3 * 3600000] },
  { args: [at('2027-03-14T12:00:00')], zone: 'America/New_York', now: at('2027-03-13T23:00:00') },
  { args: [at('2027-03-14T12:00:00')], zone: 'America/New_York', now: at('2027-03-14T00:30:00') },
  { args: [at('2027-04-04T00:00:00')], zone: 'Pacific/Auckland', now: at('2027-04-03T12:00:00') },
  { args: [T + 400 * DAY] },
];

const occ = (fields = {}) => ({ id: 'manual_1', name: 'Asha', type: 'birthday', month: 1, day: 5, _source: 'manual', ...fields });

const upcomingCases = [
  { args: [[occ({ month: 12, day: 25 }), occ({ id: 'b', name: 'Ram', month: 1, day: 2 })]] },
  { args: [[occ({ month: 1, day: 1 }), occ({ id: 'b', name: 'Maya', type: 'anniversary', month: 1, day: 9 }), occ({ id: 'c', name: 'Ki', type: 'other', month: 1, day: 3 }), occ({ id: 'd', name: 'Dup', month: 2, day: 2 })]] },
  { args: [[occ({ name: 'ASHA', month: 1, day: 5 }), occ({ id: 'dup2', name: 'asha', month: 1, day: 5, _source: 'gcal' })]] },
  { args: [[occ({ month: 12, day: 31 }), occ({ id: 'x', name: 'Late', month: 12, day: 30 })], 1] },
  { args: [[occ({ month: 2, day: 29 }), occ({ id: 'y', name: 'Leap', month: 3, day: 1 })]] },
  { args: [[]] },
  { args: [[occ({ month: 1, day: 1 }), occ({ id: 'a', name: 'A', month: 1, day: 2 }), occ({ id: 'b', name: 'B', month: 1, day: 3 }), occ({ id: 'c', name: 'C', month: 1, day: 4 })]] },
  { args: [[occ({ month: 6, day: 15 })]], zone: 'America/New_York', now: at('2027-06-14T23:00:00') },
];

const titleCases = [
  { args: [{ name: 'Asha', type: 'birthday', _source: 'manual' }] },
  { args: [{ name: "Grandma's 80th birthday", type: 'other', _source: 'manual' }] },
  { args: [{ name: 'Wedding anniversary', type: 'anniversary', _source: 'manual' }] },
  { args: [{ name: 'Moving day', type: 'other', _source: 'manual' }] },
  { args: [{ name: 'James', type: 'anniversary', _source: 'manual' }] },
  { args: [{ name: 'Dipesh', type: 'other', _source: 'google' }] },
  { args: [{ name: 'Sita', type: 'birthday', _source: 'google' }] },
  { args: [{ name: 'Ramesh', type: 'unknown', _source: 'google' }] },
];

const colorCases = [
  { args: ['Asha'] },
  { args: ['Ram'] },
  { args: [''] },
  { args: [undefined] },
  { args: ['अशा'] },
  { args: ['😀 smile'] },
  { args: ['A very long name that goes on and on and on'] },
];

export default {
  nextOccurrence: { fn: nextOccurrence, cases: nextCases },
  daysAway: { fn: daysAway, cases: daysCases },
  computeUpcoming: { fn: computeUpcoming, cases: upcomingCases },
  occasionTitle: { fn: occasionTitle, cases: titleCases },
  typeLabel: { fn: typeLabel, cases: [{ args: ['birthday'] }, { args: ['anniversary'] }, { args: ['other'] }, { args: ['x'] }] },
  avatarColor: { fn: avatarColor, cases: colorCases },
  avatarLetter: { fn: avatarLetter, cases: [{ args: ['asha'] }, { args: ['अशा'] }, { args: [''] }, { args: [null] }] },
};
