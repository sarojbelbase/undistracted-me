// Subscriptions: the next billing date, the money per month and per currency, the words
// and the colors.
import dayjs from 'dayjs';
import { nextRenewalDate } from '../../../app/widgets/subscriptions/renewalDate.js';
import { nextRenewal, formatIn, billWords, monthlyCost, totalsByCurrency, currenciesInUse, colorFor, chipTone } from '../../../app/widgets/subscriptions/utils.js';

const sub = (fields = {}) => ({ id: 'u1', presetId: null, name: 'Streams', amount: 10, currency: 'USD', cycle: 'monthly', startDate: '2026-01-10', paused: false, ...fields });

const renewalCases = [
  { args: ['2026-01-31', 'monthly', '2026-02-10'] },
  { args: ['2026-01-31', 'monthly', '2026-03-01'] },
  { args: ['2026-01-31', 'monthly', '2026-01-31'] },
  { args: ['2026-01-31', 'monthly', '2026-01-30'] },
  { args: ['2026-03-31', 'monthly', '2026-04-30'] },
  { args: ['2026-03-31', 'monthly', '2026-05-01'] },
  { args: ['2028-02-29', 'yearly', '2029-02-27'] },
  { args: ['2028-02-29', 'yearly', '2029-03-01'] },
  { args: ['2028-02-29', 'yearly', '2032-02-28'] },
  { args: ['2026-01-05', 'quarterly', '2026-02-10'] },
  { args: ['2026-01-31', 'quarterly', '2026-05-01'] },
  { args: ['2026-01-31', 'quarterly', '2026-04-30'] },
  { args: ['2026-12-20', 'weekly', '2027-01-01'] },
  { args: ['2026-12-31', 'weekly', '2027-01-01'] },
  { args: ['2026-12-31', 'weekly', '2027-01-07'] },
  { args: ['2027-06-01', 'monthly', '2027-01-01'] },
  { args: ['2026-01-15', 'fortnightly', '2026-02-10'] },
  { args: ['2026-10-31', 'monthly', '2026-11-30'] },
];

const monthCases = [
  { args: [sub({ amount: 10, cycle: 'monthly' })] },
  { args: [sub({ amount: 52, cycle: 'weekly' })] },
  { args: [sub({ amount: 120, cycle: 'quarterly' })] },
  { args: [sub({ amount: 240, cycle: 'yearly' })] },
  { args: [sub({ amount: '9.99', cycle: 'monthly' })] },
  { args: [sub({ amount: 7, cycle: 'bogus' })] },
  { args: [sub({ amount: 0, cycle: 'yearly' })] },
];

const inCases = [0, 1, 2, 6, 13, 14, 30, 59, 60, 200, 364, 365, 400, -3].map((d) => ({ args: [d] }));

const totalCases = [
  { args: [[sub({ amount: 10 }), sub({ id: 'u2', amount: 5, cycle: 'yearly' })]] },
  { args: [[sub({ amount: 10, currency: 'NPR' }), sub({ id: 'u2', amount: 3.33, currency: 'USD', cycle: 'weekly' }), sub({ id: 'u3', amount: 1.11, currency: 'EUR', cycle: 'quarterly' }), sub({ id: 'u4', amount: 99, currency: 'GBP', cycle: 'yearly' })]] },
  { args: [[sub({ paused: true }), sub({ id: 'u2', paused: true, amount: 40 })]] },
  { args: [[sub({ paused: true, currency: 'NPR', amount: 900 }), sub({ id: 'u2', amount: 5, currency: 'USD' })]] },
  { args: [[sub({ amount: 0.1 }), sub({ id: 'u2', amount: 0.2 })]] },
  { args: [[sub({ amount: 1, currency: 'INR' }), sub({ id: 'u2', amount: 2, currency: 'INR' }), sub({ id: 'u3', amount: 3, currency: 'EUR' })]] },
  { args: [[]] },
];

const inUseCases = [
  { args: [[sub({ currency: 'NPR' }), sub({ id: 'u2', currency: 'USD' }), sub({ id: 'u3', currency: 'NPR', paused: true })]] },
  { args: [[]] },
];

const colorCases = [
  { args: [sub({ presetId: 'netflix' })] },
  { args: [sub({ presetId: 'claude', name: 'Claude' })] },
  { args: [sub({ presetId: 'missing', name: 'Streams' })] },
  { args: [sub({ name: 'Streams' })] },
  { args: [sub({ name: 'Tea club' })] },
  { args: [sub({ name: '' })] },
];

export default {
  nextRenewalDate: { fn: nextRenewalDate, cases: renewalCases },
  // The page-side version, with dayjs, gives the same day as the service worker's.
  nextRenewal: {
    fn: (anchor, cycle, today) => nextRenewal(anchor, cycle, dayjs(today)).format('YYYY-MM-DD'),
    cases: renewalCases.map(({ args }) => ({ args })),
  },
  formatIn: { fn: formatIn, cases: inCases },
  billWords: { fn: billWords, cases: inCases },
  chipTone: { fn: chipTone, cases: inCases },
  monthlyCost: { fn: monthlyCost, cases: monthCases },
  totalsByCurrency: { fn: totalsByCurrency, cases: totalCases },
  currenciesInUse: { fn: currenciesInUse, cases: inUseCases },
  colorFor: { fn: colorFor, cases: colorCases },
};
