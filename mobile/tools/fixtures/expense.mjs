// Expenses: the CSV file, the period bounds, the day and month buckets, the totals and the
// category data of the expense widget.
import { readCSV, toCSV } from '../../../app/widgets/expense/csv.js';
import {
  dailyTotals,
  endOfDay,
  getPeriodBounds,
  monthlyTotals,
  startOf,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from '../../../app/widgets/expense/dates.js';
import {
  computeDayComparison,
  computeSummary,
  getCategoryInfo,
  inCurrency,
} from '../../../app/widgets/expense/useExpenses.js';

const HEADER = 'Date,Amount,Currency,Category,Note';
const T = 1798800000000; // 2027-01-01 in Kathmandu
const DAY = 86400000;
const at = (iso) => new Date(iso).getTime();

const one = (fields = {}) => ({ createdAt: T, amount: 12.5, currency: 'NPR', category: 'food', note: 'Lunch', ...fields });
const without = (key) => Object.fromEntries(Object.entries(one()).filter(([k]) => k !== key));
const file = (...lines) => [HEADER, ...lines].join('\n');

const lists = [
  [one({ note: 'a "b", c' })],
  [],
  [one()],
  [one(), one({ createdAt: T - DAY, amount: 60, category: 'groceries', note: 'Weekly shop' })],
  [one({ note: '' })],
  [without('note')],
  [one({ note: null })],
  [without('currency')],
  [without('category')],
  [one({ currency: null })],
  [one({ amount: 60 })],
  [one({ amount: 0.1 + 0.2 })],
  [one({ amount: 1234567.89 })],
  [one({ amount: 100000000000000000000 })],
  [one({ amount: 1e21 })],
  [one({ amount: 1.5e-7 })],
  [one({ amount: 0.000001 })],
  [one({ amount: '12.50' })],
  [one({ note: 'two\nlines' })],
  [one({ note: '""' })],
  [one({ note: 'खर्च १,२५०' })],
  [one({ note: '  spaced  ' })],
  [one({ category: 'a,b' })],
  [one({ createdAt: at('2026-12-31T18:14:59.999Z') })],
  [one({ createdAt: at('2026-12-31T18:15:00.000Z') })],
];

const csvCases = [
  ...lists.map((list) => ({ args: [list] })),
  { args: [[one()]], zone: 'America/New_York' },
  { args: [[one()]], zone: 'Pacific/Auckland' },
  { args: [[one()]], zone: 'UTC' },
];

const texts = [
  '',
  HEADER,
  `${HEADER}\n\n  \n`,
  'a,b,c\n1,2,3',
  'date,value\n2027-01-01,2',
  file('2027-01-01,12.5,NPR,food,"a ""b"", c"'),
  file('2027-01-01,12.5,NPR,food,Lunch', '2027-01-03,60,NPR,groceries,"Weekly shop"', '2027-01-02,4,NPR,transport,""'),
  `${HEADER}\r\n2027-01-01,12.5,NPR,food,Lunch\r\n\r\n2027-01-02,3,NPR,food,Tea\r\n`,
  `\uFEFF${file('2027-01-01,1,NPR,food,x')}`,
  'DATE,AMOUNT\n2027-01-01,5,NPR,food',
  file('2027-01-01,5,NPR'),
  file('2027-01-01,5,,'),
  file('2027-01-01,5,NPR,food'),
  file(',5,NPR,food'),
  file('2027-01-01,0,NPR,food', '2027-01-01,-4,NPR,food', '2027-01-01,abc,NPR,food', '2027-01-01,,NPR,food'),
  file('2027-01-01,12.5abc,NPR,food', '2027-01-01,1e2,NPR,food', '2027-01-01,.5,NPR,food', '2027-01-01,+7.,NPR,food'),
  // No "Infinity" here: the extension keeps it, the app leaves the line out on purpose
  // (ExpenseFixtureTest covers it).
  file('2027-01-01,"1,250",NPR,food'),
  file(' 2027-1-5 , 5 , NPR , food , padded '),
  file('2027-13-01,5,NPR,food', '2027-02-30,6,NPR,food'),
  file('not a date,5,NPR,food', '2027-01-01x,6,NPR,food'),
  file('2027-01-15T10:30:00Z,5,NPR,food', '2027-01-15T10:30,6,NPR,food', '2027-01-15T10:30:15.250+05:45,7,NPR,food'),
  file('1/15/2027,5,NPR,food', '2027/1/16,6,NPR,food'),
  file('"Jan 17, 2027",5,NPR,food', '18 January 2027,6,NPR,food'),
  file('2027-01-01,5,NPR,food,one,two', '2027-01-01,6,NPR,food,"open quote'),
  file('2027-01-01,5,NPR,fo"od",no""te'),
  file('2027-01-01,1,NPR,food,first', '2027-01-01,2,NPR,food,second'),
];

const readCases = [
  ...texts.map((text) => ({ args: [text, 'USD'] })),
  { args: [file('2027-01-01,5,,food'), 'NPR'] },
  { args: [file('2027-03-14,5,NPR,food')], zone: 'America/New_York' },
  { args: [file('2027-03-14,5,NPR,food', '2027-01-15T10:30,6,NPR,food'), 'USD'], zone: 'Pacific/Auckland' },
  { args: [file('2027-01-01,5,NPR,food'), 'USD'], zone: 'UTC' },
];

const moments = [
  '2026-12-31T18:15:00.000Z', // New Year's Day starts in Kathmandu
  '2027-01-03T06:00:00.000Z', // a Sunday
  '2027-01-04T06:00:00.000Z', // a Monday
  '2028-02-29T12:00:00.000Z',
  '2027-03-14T12:00:00.000Z', // New York moves its clock
  '2027-04-04T12:00:00.000Z', // Auckland moves its clock
  '2027-10-31T23:30:00.000Z',
].map(at);

const ZONES = ['America/New_York', 'Pacific/Auckland', 'UTC'];

const periodCases = ['week', 'month', 'year'].flatMap((range) => [
  ...moments.flatMap((now) => [0, -1].map((offset) => ({ args: [range, offset], now }))),
  { args: [range, 1] },
  { args: [range, -14] },
  ...ZONES.map((zone) => ({ args: [range, 0], now: at('2027-03-14T12:00:00.000Z'), zone })),
]);

const dayOffsets = [0, 1, 2, 7, -1];
const weekStarts = ['monday', 'sunday'];
const ranges = ['week', 'month', 'year'];

const startOfDayCases = dayOffsets.flatMap((offset) => moments.map((now) => ({ args: [offset], now })));
const endOfDayCases = dayOffsets.flatMap((offset) => moments.map((now) => ({ args: [offset], now })));
const startOfWeekCases = [
  ...weekStarts.flatMap((ws) => moments.map((now) => ({ args: [ws], now }))),
  ...ZONES.map((zone) => ({ args: ['monday'], now: at('2027-03-14T12:00:00.000Z'), zone })),
  { args: [] },
];
const startOfMonthCases = moments.map((now) => ({ args: [], now }));
const startOfYearCases = moments.map((now) => ({ args: [], now }));
const startOfCases = ranges.flatMap((range) => weekStarts.flatMap((ws) => moments.map((now) => ({ args: [range, ws], now }))));

// Expenses for the totals and the buckets: the same list in every case, with one in each currency.
const exp = (iso, amount, currency, category, note) => ({
  id: `exp_${at(iso)}_abcdef`,
  amount,
  ...(currency === undefined ? {} : { currency }),
  category,
  ...(note === undefined ? {} : { note }),
  createdAt: at(iso),
});
const SAMPLE = [
  exp('2026-12-20T06:00:00+05:45', 120, 'NPR', 'food', 'Tea'),
  exp('2026-12-31T08:00:00+05:45', 45.5, 'NPR', 'transport'),
  exp('2027-01-01T09:30:00+05:45', 300, 'NPR', 'groceries', 'Weekly'),
  exp('2027-01-02T23:50:00+05:45', 12.25, 'USD', 'food'),
  exp('2027-01-03T12:00:00+05:45', 60, undefined, 'rent'),
  exp('2027-01-03T12:30:00+05:45', 0.1, 'NPR', 'food'),
  exp('2027-01-03T12:45:00+05:45', 0.2, 'NPR', 'food'),
  exp('2027-01-05T18:00:00+05:45', 9.99, 'NPR', 'tech', 'Cable'),
  exp('2027-01-09T10:00:00+05:45', 700, 'NPR', 'travel'),
  exp('2027-02-10T10:00:00+05:45', 35, 'USD', 'work'),
  exp('2027-06-15T10:00:00+05:45', 2, 'NPR', 'gifts', ''),
  exp('2027-10-30T23:59:59+05:45', 18, 'NPR', 'other'),
];
const LISTS = [
  SAMPLE,
  [],
  [SAMPLE[3]],
  SAMPLE.filter((e) => e.currency !== 'USD'),
];

const dailyWindows = [
  [at('2026-12-31T18:15:00.000Z'), at('2027-01-03T18:14:59.999Z')],
  [at('2027-01-01T00:00:00+05:45'), at('2027-01-09T23:59:59.999+05:45')],
  [at('2026-12-30T12:00:00Z'), at('2027-01-01T12:00:00Z')],
  [at('2027-01-03T12:00:00+05:45'), at('2027-01-03T12:00:00+05:45')],
];
const dailyCases = LISTS.flatMap((list) => dailyWindows.flatMap(([start, end]) => ZONES.map((zone) => ({ args: [list, start, end], zone }))));

const monthlyWindows = [
  [at('2026-10-15T12:00:00+05:45'), at('2027-02-10T12:00:00+05:45')],
  [at('2027-01-01T00:00:00+05:45'), at('2027-01-31T23:59:59+05:45')],
  [at('2026-12-31T18:15:00.000Z'), at('2027-12-31T23:59:59+05:45')],
  [at('2027-06-01T00:00:00+05:45'), at('2027-02-01T00:00:00+05:45')],
];
const monthlyCases = LISTS.flatMap((list) => monthlyWindows.flatMap(([start, end]) => ZONES.map((zone) => ({ args: [list, start, end], zone }))));

const summaryCases = LISTS.flatMap((list) => ranges.flatMap((range) => weekStarts.flatMap((ws) =>
  ['NPR', 'USD'].flatMap((currency) => [moments[0], moments[4], moments[6]].map((now) => ({ args: [list, range, ws, currency], now })))),
));

const dayCases = LISTS.flatMap((list) => ['NPR', 'USD', ''].flatMap((currency) =>
  moments.map((now) => ({ args: [list, currency], now })),
));

const inCurrencyCases = LISTS.flatMap((list) => ['NPR', 'USD', ''].map((currency) => ({ args: [list, currency] })));

const categoryIds = ['bills', 'rent', 'groceries', 'health', 'food', 'shopping', 'tech', 'gifts', 'transport', 'travel', 'work', 'insurance', 'entertainment', 'other', 'missing', ''];
const categoryCases = categoryIds.map((id) => ({ args: [id] }));

// The widget returns an icon too: the port checks the words only.
const categoryInfo = (id) => {
  const c = getCategoryInfo(id);
  return { id: c.id, label: c.label, description: c.description };
};

export default {
  toCSV: { fn: toCSV, cases: csvCases },
  readCSV: { fn: readCSV, cases: readCases },
  getPeriodBounds: { fn: getPeriodBounds, cases: periodCases },
  startOfDay: { fn: startOfDay, cases: startOfDayCases },
  endOfDay: { fn: endOfDay, cases: endOfDayCases },
  startOfWeek: { fn: startOfWeek, cases: startOfWeekCases },
  startOfMonth: { fn: startOfMonth, cases: startOfMonthCases },
  startOfYear: { fn: startOfYear, cases: startOfYearCases },
  startOf: { fn: startOf, cases: startOfCases },
  dailyTotals: { fn: (list, start, end) => dailyTotals(list, new Date(start), new Date(end)), cases: dailyCases },
  monthlyTotals: { fn: (list, start, end) => monthlyTotals(list, new Date(start), new Date(end)), cases: monthlyCases },
  computeSummary: { fn: computeSummary, cases: summaryCases },
  computeDayComparison: { fn: computeDayComparison, cases: dayCases },
  inCurrency: { fn: inCurrency, cases: inCurrencyCases },
  getCategoryInfo: { fn: categoryInfo, cases: categoryCases },
};

