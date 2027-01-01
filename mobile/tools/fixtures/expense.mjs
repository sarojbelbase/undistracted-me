// Expenses: the CSV file and the period bounds.
import { readCSV, toCSV } from '../../../app/widgets/expense/csv.js';
import { getPeriodBounds } from '../../../app/widgets/expense/dates.js';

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
  file('2027-01-01,"1,250",NPR,food', '2027-01-01,Infinity,NPR,food'),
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

const periodCases = ['week', 'month', 'year'].flatMap((range) => [
  ...moments.flatMap((now) => [0, -1].map((offset) => ({ args: [range, offset], now }))),
  { args: [range, 1] },
  { args: [range, -14] },
  ...['America/New_York', 'Pacific/Auckland', 'UTC'].map((zone) => ({ args: [range, 0], now: at('2027-03-14T12:00:00.000Z'), zone })),
]);

export default {
  toCSV: { fn: toCSV, cases: csvCases },
  readCSV: { fn: readCSV, cases: readCases },
  getPeriodBounds: { fn: getPeriodBounds, cases: periodCases },
};
