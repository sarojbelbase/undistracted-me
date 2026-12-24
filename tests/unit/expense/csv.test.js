import { describe, expect, it } from 'vitest';
import { exampleCSV, readCSV, toCSV } from '../../../app/widgets/expense/csv';
import { onDay } from '../../../app/widgets/expense/dates';
import { toLocalDateStr } from '../../../app/utilities';

const HEADER = 'Date,Amount,Currency,Category,Note';
const day = (e) => toLocalDateStr(new Date(e.createdAt));

describe('expense file', () => {
  it('writes the same columns as always', () => {
    const at = new Date(2026, 11, 3, 9).getTime();
    expect(toCSV([{ createdAt: at, amount: 12.5, currency: 'USD', category: 'food', note: 'Tea, "hot"' }, { createdAt: at, amount: 4, currency: 'NPR', category: 'transport' }]))
      .toBe(`${HEADER}\n2026-12-03,12.5,USD,food,"Tea, ""hot"""\n2026-12-03,4,NPR,transport,""`);
  });

  it('reads back what it wrote, on the same day', () => {
    const at = new Date(2026, 0, 1, 0, 5).getTime();
    const { expenses, error } = readCSV(toCSV([{ createdAt: at, amount: 7, currency: 'EUR', category: 'gifts', note: 'a, b' }]), 'USD');
    expect(error).toBeUndefined();
    expect(expenses).toEqual([expect.objectContaining({ amount: 7, currency: 'EUR', category: 'gifts', note: 'a, b' })]);
    expect(day(expenses[0])).toBe('2026-01-01');
  });

  it('puts the newest first, fills gaps and leaves out lines that make no sense', () => {
    const { expenses } = readCSV([
      HEADER,
      '2026-01-02,5,,,\r',
      '2026-03-04,6,INR,food,"late"\r',
      'someday,6,INR,food,',
      '2026-03-04,-1,INR,food,',
      '2026-03-04,INR',
    ].join('\n'), 'NPR');
    expect(expenses.map((e) => [day(e), e.amount, e.currency, e.category, e.note])).toEqual([
      ['2026-03-04', 6, 'INR', 'food', 'late'],
      ['2026-01-02', 5, 'NPR', 'other', ''],
    ]);
  });

  it('says what is wrong with a file', () => {
    expect(readCSV('', 'USD').error).toBe('empty');
    expect(readCSV('foo,bar\n1,2', 'USD').error).toBe('columns');
    expect(readCSV(`${HEADER}\nx,y,z,food,`, 'USD').error).toBe('none');
  });

  it('gives an example that can be read', () => {
    const { expenses } = readCSV(exampleCSV('NPR'), 'USD');
    expect(expenses).toHaveLength(3);
    expect(new Set(expenses.map((e) => e.currency))).toEqual(new Set(['NPR']));
  });
});

describe('onDay', () => {
  it('moves the day and keeps the time', () => {
    const at = new Date(2026, 11, 31, 18, 45, 10).getTime();
    expect(onDay('2026-02-28', at)).toBe(new Date(2026, 1, 28, 18, 45, 10).getTime());
  });
});
