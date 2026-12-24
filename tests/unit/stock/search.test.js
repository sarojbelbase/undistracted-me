import { describe, it, expect } from 'vitest';
import { findCompanies, mergeResults, POPULAR, ROWS, toRows } from '../../../app/widgets/stock/search';

const companies = [
  { symbol: 'NABILP', name: 'Nabil Bank Promoter Share' },
  { symbol: 'NABIL', name: 'Nabil Bank Limited' },
  { symbol: 'SANIMA', name: 'Sanima Bank Limited' },
  { symbol: 'NTC', name: 'Nepal Doorsanchar Company Limited' },
  { symbol: 'UNL', name: 'Unilever Nepal Limited' },
];
const symbols = (rows) => rows.map((r) => r.symbol);
const make = (n, name) => Array.from({ length: n }, (_, i) => ({ symbol: `${name}${i}` }));

describe('findCompanies', () => {
  it('puts the ticker itself first, then how it starts, then the name', () => {
    expect(symbols(findCompanies(companies, 'nabil'))).toEqual(['NABIL', 'NABILP']);
    expect(symbols(findCompanies(companies, 'nepal'))).toEqual(['NTC', 'UNL']);
    expect(symbols(findCompanies(companies, ' BANK '))).toEqual(['NABIL', 'NABILP', 'SANIMA']);
  });

  it('knows the market index', () => {
    expect(symbols(findCompanies(companies, 'nepse'))[0]).toBe('NEPSE');
  });

  it('finds nothing for nothing', () => {
    expect(findCompanies(companies, '  ')).toEqual([]);
    expect(findCompanies(companies, 'zzz')).toEqual([]);
  });
});

describe('toRows', () => {
  it('marks a ticker as international', () => {
    expect(toRows([{ symbol: 'AAPL', name: 'Apple Inc.', exchange: 'NASDAQ' }]))
      .toEqual([{ symbol: 'INTL:AAPL', name: 'Apple Inc.', market: 'NASDAQ' }]);
  });
});

describe('mergeResults', () => {
  it('keeps a place for what is still on its way, so rows never move', () => {
    const before = mergeResults(make(8, 'N'), [], true);
    const after = mergeResults(make(8, 'N'), make(4, 'I'), false);
    expect(symbols(before.rows)).toEqual(['N0', 'N1', 'N2']);
    expect(before.waiting).toBe(2);
    expect(symbols(after.rows)).toEqual(['N0', 'N1', 'N2', 'I0', 'I1']);
    expect(after).toMatchObject({ waiting: 0, more: 7 });
  });

  it('fills the list from one market when the other has little', () => {
    expect(symbols(mergeResults(make(8, 'N'), [], false).rows)).toHaveLength(ROWS);
    expect(symbols(mergeResults(make(8, 'N'), make(1, 'I'), false).rows)).toEqual(['N0', 'N1', 'N2', 'N3', 'I0']);
    expect(symbols(mergeResults(make(1, 'N'), make(9, 'I'), false).rows)).toEqual(['N0', 'I0', 'I1', 'I2', 'I3']);
  });

  it('never shows more than fits', () => {
    for (const [n, i] of [[0, 0], [2, 3], [9, 9], [0, 9]]) {
      const out = mergeResults(make(n, 'N'), make(i, 'I'), false);
      expect(out.rows.length + out.more).toBe(n + i);
      expect(out.rows.length).toBeLessThanOrEqual(ROWS);
    }
  });
});

describe('POPULAR', () => {
  it('has enough left when the card is full', () => {
    expect(POPULAR.length - 3).toBeGreaterThanOrEqual(ROWS);
  });
});
