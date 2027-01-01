// Calendar: the days that get a dot. The month grid and the other date are in time.mjs.
import { buildEventDateSet } from '../../../app/widgets/calendar/utils.js';

const day = (n) => `2027-01-${String(n).padStart(2, '0')}`;
const lists = [
  [],
  [{}],
  [{ startDate: '' }],
  [{ startDate: day(1) }],
  [{ startDate: day(1) }, { startDate: day(1) }],
  [{ startDate: day(2) }, { startDate: day(1) }, { startDate: '' }, { title: 'x' }],
  ...Array.from({ length: 20 }, (_, i) => Array.from({ length: i + 1 }, (_, j) => ({ startDate: day((j % 7) + 1), endDate: day(28) }))),
];

export default {
  buildEventDateSet: { fn: (events) => [...buildEventDateSet(events)], cases: lists.map((l) => ({ args: [l] })) },
};
