// Countdown: the next occurrence, the mode, the count to and from a date, and the pins.
import {
  modeOf,
  getNextOccurrence,
  formatCountdown,
  formatSince,
  spanTo,
  resolveCustomTarget,
  resolveTaskTarget,
  resolveOccasionTarget,
} from '../../../app/widgets/countdown/utils.js';

const T = 1798800000000; // 2027-01-01 in Kathmandu
const DAY = 86400000;
const at = (iso) => new Date(iso).getTime();

const cd = (fields = {}) => ({
  id: 'cd_1',
  title: 'Exam',
  targetDate: '2027-01-20',
  targetTime: '',
  repeat: 'none',
  mode: 'countdown',
  ...fields,
});

const modeCases = [
  { args: [cd()] },
  { args: [cd({ targetDate: '2026-12-31' })] },
  { args: [cd({ targetDate: '2027-01-01' })] },
  { args: [cd({ targetDate: '2027-01-01', targetTime: '09:00' })] },
  { args: [cd({ targetDate: '2027-01-01', targetTime: '23:00' })] },
  { args: [cd({ targetDate: '2026-12-31', repeat: 'weekly' })] },
  { args: [cd({ targetDate: '2026-12-31', repeat: 'yearly' })] },
  { args: [cd({ targetDate: '2026-03-01', repeat: 'monthly' })] },
  { args: [cd({ targetDate: '2028-02-29' })] },
  { args: [cd({ targetDate: '2028-02-29' })], now: at('2029-03-01T10:00:00') },
  { args: [cd({ targetDate: '2027-02-28', targetTime: '12:00' })], now: at('2027-02-28T11:59:59') },
  { args: [cd({ targetDate: '2027-02-28', targetTime: '12:00' })], now: at('2027-02-28T12:00:01') },
  { args: [cd({ targetDate: '2026-11-01' })], zone: 'America/New_York' },
  { args: [cd({ targetDate: '2027-03-14', targetTime: '02:30' })], zone: 'America/New_York', now: at('2027-03-14T00:00:00') },
];

const nextCases = [
  { args: [cd()] },
  { args: [cd({ targetDate: '2026-12-01', targetTime: '08:15' })] },
  { args: [cd({ targetDate: '2026-12-31', repeat: 'weekly' })] },
  { args: [cd({ targetDate: '2026-12-31', repeat: 'weekly', targetTime: '07:00' })], now: at('2027-01-04T06:59:00') },
  { args: [cd({ targetDate: '2026-01-31', repeat: 'monthly' })], now: at('2026-02-10T00:00:00') },
  { args: [cd({ targetDate: '2026-01-31', repeat: 'monthly' })], now: at('2026-03-01T00:00:00') },
  { args: [cd({ targetDate: '2026-03-31', repeat: 'monthly' })], now: at('2026-04-30T12:00:00') },
  { args: [cd({ targetDate: '2026-12-31', repeat: 'monthly' })], now: at('2027-02-28T12:00:00') },
  { args: [cd({ targetDate: '2028-02-29', repeat: 'yearly' })], now: at('2029-03-01T10:00:00') },
  { args: [cd({ targetDate: '2028-02-29', repeat: 'yearly' })], now: at('2029-02-27T10:00:00') },
  { args: [cd({ targetDate: '2028-02-29', repeat: 'yearly' })], now: at('2032-01-01T00:00:00') },
  { args: [cd({ targetDate: '2026-06-15', repeat: 'yearly' })], now: at('2027-06-15T00:00:00') },
  { args: [cd({ targetDate: '2026-06-15', repeat: 'yearly' })], now: at('2027-06-14T23:59:00') },
  { args: [cd({ targetDate: '2026-11-01', targetTime: '01:30', repeat: 'weekly' })], zone: 'America/New_York', now: at('2027-03-13T12:00:00') },
  { args: [cd({ targetDate: '2026-12-25', targetTime: '10:00' })], zone: 'Pacific/Auckland' },
];

const countCases = [
  { args: [T + 3 * DAY + 4 * 3600000 + 5 * 60000, T] },
  { args: [T + 3 * DAY + 4 * 3600000 + 5 * 60000 + 30000, T] },
  { args: [T, T] },
  { args: [T + 1000, T] },
  { args: [T - 5 * DAY, T] },
  { args: [T + 59 * 60000, T] },
  { args: [T + 400 * DAY, T] },
  { args: [T + 1000] },
];

const sinceCases = [
  { args: [T - 3 * DAY - 2 * 3600000 - 7 * 60000, T] },
  { args: [T - 400 * DAY, T] },
  { args: [T, T] },
  { args: [T + 10 * DAY, T] },
  { args: [at('2026-01-01T00:00:00'), at('2027-01-01T00:00:00')] },
  { args: [T - 30 * DAY] },
];

const spanCases = [
  { args: [T + 5 * 60000, T] },
  { args: [T + 60 * 60000, T] },
  { args: [T + DAY, T] },
  { args: [T + DAY * 12, T] },
  { args: [T - DAY * 3, T] },
  { args: [T, T] },
  { args: [T + 2 * 3600000 * 1, T] },
  { args: [T + 90 * 60000, T] },
];

const customCases = [
  {
    args: [{ type: 'custom', id: 'cd_1' }, [cd({ title: 'Exam', targetDate: '2027-01-20', targetTime: '10:00' })]],
  },
  {
    args: [{ type: 'custom', id: 'cd_1' }, [cd({ targetDate: '2026-12-31', repeat: 'weekly' })]],
  },
  {
    args: [{ type: 'custom', id: 'cd_1' }, [cd({ targetDate: '2026-12-31', mode: 'since' })]],
  },
  {
    args: [{ type: 'custom', id: 'gone' }, [cd()]],
  },
  {
    args: [{ type: 'custom', id: 'gone' }, []],
  },
];

const taskCases = [
  { args: [{ type: 'task', id: 't1', title: 'File taxes', due: '2027-01-15T10:00:00.000Z' }] },
  { args: [{ type: 'task', id: 't1', title: 'File taxes', due: '' }] },
  { args: [{ type: 'task', id: 't1', title: 'File taxes', due: 'not a date' }] },
  { args: [{ type: 'task', id: 't1', title: 'File taxes', due: '2027-01-15T10:00:00.000Z' }], zone: 'Pacific/Auckland' },
];

const occasionCases = [
  { args: [{ type: 'occasion', id: 'o1', title: "Asha's birthday", nextDate: '2027-02-10T00:00:00.000Z' }] },
  { args: [{ type: 'occasion', id: 'o1', title: "Asha's birthday", nextDate: '' }] },
  { args: [{ type: 'occasion', id: 'o1', title: "Asha's birthday", nextDate: 'nope' }] },
];

export default {
  modeOf: { fn: modeOf, cases: modeCases },
  getNextOccurrence: { fn: getNextOccurrence, cases: nextCases },
  formatCountdown: { fn: formatCountdown, cases: countCases },
  formatSince: { fn: formatSince, cases: sinceCases },
  spanTo: { fn: spanTo, cases: spanCases },
  resolveCustomTarget: { fn: (pinned, custom) => resolveCustomTarget(pinned, custom), cases: customCases },
  resolveTaskTarget: { fn: resolveTaskTarget, cases: taskCases },
  resolveOccasionTarget: { fn: resolveOccasionTarget, cases: occasionCases },
};
