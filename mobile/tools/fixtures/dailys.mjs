// Daily read: which line a day shows and which short one stands in for a long one.
import { dayIndex, pickForDay, pickShort } from '../../../app/widgets/dailys/useDailyPicks.js';

const long = 'A line that goes on and on, far past what the smallest tile can hold, until nobody has any room left for it.';
const edge = 'x'.repeat(90);
const over = 'x'.repeat(91);
const list = [{ text: 'first' }, { text: long }, { text: over }, { text: edge }, { text: 'last' }];
const allLong = [{ text: long }, { text: over }];

const times = [0, 1, 86_399_999, 86_400_000, 86_400_001, 1_798_761_599_999, 1_798_761_600_000, 1_800_000_000_000];
const days = [0, 1, 2, 3, 4, 5, 6, 7, 364, 365, 20_454, 20_455, 100_001];

export default {
  dayIndex: { fn: dayIndex, cases: times.map((t) => ({ args: [t] })) },
  pickForDay: { fn: pickForDay, cases: days.map((d) => ({ args: [list, d] })) },
  pickShort: {
    fn: pickShort,
    cases: [...days.map((d) => ({ args: [list, d] })), { args: [allLong, 0] }, { args: [allLong, 3] }],
  },
};
