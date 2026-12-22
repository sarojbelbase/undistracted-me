import { describe, it, expect } from 'vitest';
import { computeSummary, computeDayComparison, inCurrency } from '../../../app/widgets/expense/useExpenses';

const now = Date.now();
const list = [
  { id: 'a', amount: 100, currency: 'USD', category: 'food', createdAt: now },
  { id: 'b', amount: 5000, currency: 'NPR', category: 'food', createdAt: now },
  { id: 'c', amount: 20, category: 'food', createdAt: now },
];

describe('expense totals and currency', () => {
  it('leaves out entries saved in another currency', () => {
    expect(inCurrency(list, 'USD').map((e) => e.id)).toEqual(['a', 'c']);
    expect(computeSummary(list, 'year', 'monday', 'USD').total).toBe(120);
    expect(computeSummary(list, 'year', 'monday', 'NPR').total).toBe(5020);
    expect(computeDayComparison(list, 'USD').today.total).toBe(120);
  });
});
